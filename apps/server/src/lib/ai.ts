// Chat client with two independent providers, both through the Vercel AI SDK (`ai`). Owner: optional LLM path
// (docs/deploy.md). With ANTHROPIC_API_KEY set, calls go to Claude (`@ai-sdk/anthropic`, model CLAUDE_MODEL);
// otherwise, with AI_API_KEY set, to an OpenAI-compatible gateway (`@ai-sdk/openai-compatible`, AI_BASE_URL,
// AI_MODEL). Neither path reads the other's variables.
// One place for keys, models, timeout and named system prompts (src/ai/prompts/).
// Every failure — missing key, HTTP error, timeout, refusal, bad JSON — returns null so the product keeps
// working without AI.
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { DEFAULT_COMPANION_NAME } from '@app/shared';
import { type LanguageModel, generateText, jsonSchema, type ModelMessage, NoObjectGeneratedError, Output, type SystemModelMessage } from 'ai';
import { loadPrompt } from '../ai/prompts';
import { annotate } from '../../../classes-server/audit-core.mjs';
import { log } from '../../../classes-server/observability.mjs';

export type ChatRole = 'user' | 'assistant';
export type ChatMessage = Extract<ModelMessage, { role: ChatRole }>;

export interface ChatRequest {
  /** Name of a file in `src/ai/prompts/` (without `.md`), sent as the system prompt. */
  prompt?: string;
  system?: string;
  /** A system prefix that is the same for every learner, sent before the rest of the system prompt. On the Claude path
   *  it ends with a cache breakpoint, so later calls with the same bytes read it from Anthropic's prompt cache. */
  cachedSystem?: string;
  messages?: ChatMessage[];
  user?: string;
  /** OpenAI-compatible path only; Claude runs with its default sampling. */
  temperature?: number;
  /** OpenAI-compatible path only: ask for a JSON object (`response_format: json_object`). */
  json?: boolean;
  /** Ask for JSON that matches this schema (OpenAI: `response_format: json_schema`, strict; Claude:
   *  `output_config.format`). Takes precedence over `json`. */
  schema?: { name: string; schema: object };
  /** Cap on answer tokens (`max_tokens`; Claude adds THINKING_HEADROOM on top). */
  maxTokens?: number;
  timeoutMs?: number;
  /** Who the AI is to the learner (companionPersona in lib/companions.ts); default name and no species if absent. */
  persona?: { name: string; species?: string };
}

/** `inputTokens` is all input (cached or not), `totalTokens` that plus `outputTokens`; the cache counts are the part of
 *  the input read from or written to the prompt cache (0 off the Claude path or without `cachedSystem`). `modelId` is
 *  the model the call went to, for pricing (aiRepCost). */
type ChatResult = {
  text: string;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
} | null;

const DEFAULT_TIMEOUT_MS = 8000;

const DEFAULT_BASE = 'http://127.0.0.1:55250/v1';
const DEFAULT_MODEL = 'gpt-6-luna';

const DEFAULT_CLAUDE_MODEL = 'claude-haiku-5-5';
const DEFAULT_CLAUDE_MAX_TOKENS = 1024;
/** Haiku 5.5 thinks adaptively by default and thinking tokens count against max_tokens; this headroom keeps the
 *  thinking from truncating the answer. */
const THINKING_HEADROOM = 4000;

/** Read globalThis.fetch per request so tests can replace it. */
const fetchAtCallTime: typeof fetch = (input, init) => globalThis.fetch(input, init);

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.AI_API_KEY);
}

/** Strip a ```json ... ``` fence some models wrap around a JSON object. */
export function unwrapJsonText(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return (fenced ? fenced[1] : trimmed).trim();
}

/**
 * Returns the assistant text, or null if AI is unset or anything goes wrong.
 */
export async function chatCompletion(req: ChatRequest): Promise<string | null> {
  return (await chatCompletionWithUsage(req))?.text ?? null;
}

/**
 * Like `chatCompletion`, plus the model and the tokens the call used (0 when the gateway omits it), for callers that
 * charge for them (paid Mina answers: chargeAiRep in lib/rep-spend.ts).
 */
export async function chatCompletionWithUsage(req: ChatRequest): Promise<ChatResult> {
  const claudeKey = process.env.ANTHROPIC_API_KEY;
  if (claudeKey) {
    if (process.env.STEMINA_E2E_NO_EXTERNAL === '1') {
      throw new Error('[E2E_GUARD_BLOCKED] Refusing Anthropic AI call in E2E no-external mode.');
    }
    return claudeCompletion(claudeKey, req);
  }
  const key = process.env.AI_API_KEY;
  if (key) {
    if (process.env.STEMINA_E2E_NO_EXTERNAL === '1' && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(process.env.AI_BASE_URL ?? DEFAULT_BASE)) {
      throw new Error('[E2E_GUARD_BLOCKED] Refusing external AI gateway call in E2E no-external mode.');
    }
    return openAiCompletion(key, req);
  }
  return null;
}

/** Claude through the Messages API, effort `medium`, no sampling params. */
function claudeCompletion(apiKey: string, req: ChatRequest): Promise<ChatResult> {
  const anthropic = createAnthropic({
    apiKey,
    fetch(input, init) {
      // The SDK turns pattern into a description. Mina's schema uses Claude's supported
      // regex subset, so send it intact to enforce nonblank fields during generation.
      if (req.schema?.name !== 'mina_turn') return fetchAtCallTime(input, init);
      const body = JSON.parse(String(init?.body));
      body.output_config.format.schema = req.schema.schema;
      return fetchAtCallTime(input, { ...init, body: JSON.stringify(body) });
    },
  });
  return complete(anthropic(process.env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL), req, {
    maxOutputTokens: (req.maxTokens ?? DEFAULT_CLAUDE_MAX_TOKENS) + THINKING_HEADROOM,
    // `outputFormat` sends a schema as `output_config.format`, never the JSON-tool fallback.
    providerOptions: { anthropic: { effort: 'medium', structuredOutputMode: 'outputFormat' } },
  }, true);
}

/** OpenAI-compatible gateway (`/chat/completions`). */
function openAiCompletion(apiKey: string, req: ChatRequest): Promise<ChatResult> {
  const gateway = createOpenAICompatible({
    name: 'gateway',
    apiKey,
    baseURL: (process.env.AI_BASE_URL ?? DEFAULT_BASE).replace(/\/+$/, ''),
    supportsStructuredOutputs: true,
    fetch: fetchAtCallTime,
    // JSON mode without a schema goes on the wire directly: `Output.json()` would reject a fenced reply that
    // `unwrapJsonText` can still read.
    ...(req.json && !req.schema ? { transformRequestBody: (body) => ({ ...body, response_format: { type: 'json_object' } }) } : {}),
  });
  return complete(gateway(process.env.AI_MODEL || DEFAULT_MODEL), req, {
    temperature: req.temperature ?? 0,
    ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}),
  }, false);
}

/** The system prompt every call sends: the base layer (src/ai/prompts/base.md, with the persona's name and look)
 *  first, then the task prompt (`system`, else the named `prompt`), if any. */
export function systemPrompt(req: Pick<ChatRequest, 'prompt' | 'system' | 'persona'>): string {
  const species = req.persona?.species;
  const base = loadPrompt('base')
    .replaceAll('{{name}}', req.persona?.name ?? DEFAULT_COMPANION_NAME)
    .replaceAll('{{appearance}}', species ? ` You appear to the learner as a ${species.toLowerCase()}.` : '');
  const task = req.system ?? (req.prompt ? loadPrompt(req.prompt) : undefined);
  return task ? `${base}\n\n${task}` : base;
}

/** One attempt, hard timeout; returns the raw text (JSON text for a schema) or null. */
async function complete(
  model: LanguageModel,
  req: ChatRequest,
  settings: Pick<Parameters<typeof generateText>[0], 'temperature' | 'maxOutputTokens' | 'providerOptions'>,
  cache: boolean,
): Promise<ChatResult> {
  const started = Date.now();
  // For the audit row of the request this call runs in: which model, how long, how many tokens. Never the text.
  const modelId = typeof model === 'string' ? model : model.modelId;
  try {
    const messages: ModelMessage[] = [...(req.messages ?? [])];
    if (req.user) messages.push({ role: 'user', content: req.user });
    if (messages.length === 0) return null;
    const system = systemPrompt(req);
    // With a cache breakpoint the shared prefix is its own system block, marked, then the rest; otherwise one string.
    const instructions: string | SystemModelMessage[] = !req.cachedSystem
      ? system
      : cache
        ? [{ role: 'system', content: req.cachedSystem, providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } }, { role: 'system', content: system }]
        : `${req.cachedSystem}\n\n${system}`;
    const res = await generateText({
      model,
      instructions,
      messages,
      ...settings,
      ...(req.schema ? { output: Output.object({ schema: jsonSchema(req.schema.schema as Parameters<typeof jsonSchema>[0]), name: req.schema.name }) } : {}),
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(req.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    const cacheReadTokens = res.usage.inputTokenDetails?.cacheReadTokens ?? 0;
    const cacheWriteTokens = res.usage.inputTokenDetails?.cacheWriteTokens ?? 0;
    annotate({ ai: { model: modelId, latencyMs: Date.now() - started, inputTokens: res.usage.inputTokens ?? null, outputTokens: res.usage.outputTokens ?? null, cacheReadTokens, cacheWriteTokens, finish: res.finishReason } });
    // Anthropic `stop_reason: refusal` and an OpenAI-style `refusal` both surface as `content-filter`.
    if (res.finishReason === 'content-filter') return null;
    if (!res.text.trim()) return null;
    const inputTokens = res.usage.inputTokens ?? 0;
    const outputTokens = res.usage.outputTokens ?? 0;
    return { text: res.text, modelId, inputTokens, outputTokens, totalTokens: inputTokens + outputTokens, cacheReadTokens, cacheWriteTokens };
  } catch (e) {
    const mina = req.schema?.name === 'mina_turn';
    log.play.error(e, {
      code: 'AI_COMPLETION_FAILED', operation: mina ? 'mina.turn' : 'ai.complete',
      message: mina ? 'Ask Mina could not generate a reply' : 'AI completion failed',
    });
    annotate({ ai: { model: modelId, latencyMs: Date.now() - started, finish: e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'error' } });
    if (req.schema?.name === 'mina_turn') {
      // The SDK parses completed JSON before the route sees it. Never log its raw error or model text.
      if (NoObjectGeneratedError.isInstance(e) && e.finishReason === 'stop') annotate({ validation: { field: 'root', reason: 'invalid_json' } });
      console.warn('Ask Mina call failed:', e instanceof Error ? e.name : 'unknown');
      return null;
    }
    // Callers fall back silently, so this line is the only trace of why an AI answer was not used.
    console.warn(`AI call failed (${req.prompt ?? 'inline prompt'}):`, e instanceof Error ? `${e.name}: ${e.message}` : e);
    return null;
  }
}

/**
 * Like `chatCompletion`, then parse the assistant text as JSON. Returns null on parse failure.
 */
export async function chatJson<T>(req: ChatRequest): Promise<T | null> {
  const text = await chatCompletion({ ...req, json: req.json ?? true });
  if (!text) return null;
  try {
    return JSON.parse(unwrapJsonText(text)) as T;
  } catch {
    return null;
  }
}
