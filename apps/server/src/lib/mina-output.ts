import type { MinaStoredBlock } from '@app/shared';
import { z } from 'zod';
import { newId } from './ids';

// Claude cannot constrain array lengths beyond minItems: 1. Name the slots on the model side
// and keep the ordered arrays in storage and in the Play API.
const text = z.string().regex(/\S/);
const step = z.strictObject({ text, why: z.string().nullable() });
const optionalStep = step.nullable();
const example = z.strictObject({
  problem: text,
  equation: z.string().nullable(),
  steps: z.strictObject({ 1: step, 2: optionalStep, 3: optionalStep, 4: optionalStep, 5: optionalStep, 6: optionalStep }),
  answer: text,
});
const check = z.strictObject({ prompt: text, options: z.strictObject({ A: text, B: text, C: text.nullable() }) });
const question = z.strictObject({
  stem: text,
  options: z.strictObject({ A: text, B: text, C: text, D: text }),
  answer: z.literal([0, 1, 2, 3]),
  explain: text,
});

// The six teaching patterns in mina-teach. The discriminant also gives a precise error path
// when only one field of a lesson is invalid.
const reply = z.strictObject({
  concept: z.number().nullable(),
  blocks: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('lesson'), idea: text, example, check }),
    z.strictObject({ kind: z.literal('practice'), idea: text, question }),
    z.strictObject({ kind: z.literal('question'), question }),
    z.strictObject({ kind: z.literal('example'), example, check }),
    z.strictObject({ kind: z.literal('clarification'), idea: text, check }),
    z.strictObject({ kind: z.literal('idea'), idea: text }),
  ]),
});

// Claude accepts anyOf. Each kind is unique, so the alternatives are mutually exclusive.
export const MINA_SCHEMA_WITH_CONCEPT = z.toJSONSchema(reply, {
  reused: 'ref',
  override: ({ jsonSchema }) => {
    if (jsonSchema.oneOf) {
      jsonSchema.anyOf = jsonSchema.oneOf;
      delete jsonSchema.oneOf;
    }
  },
});

export function parseMinaReply(json: string) {
  let raw: unknown;
  try {
    // Strip stray control characters in maths, preserving newlines and tabs.
    raw = JSON.parse(json, (_, value) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '') : value);
  } catch {
    return { error: { field: 'root', reason: 'invalid_json' } };
  }
  const result = reply.safeParse(raw);
  if (!result.success) {
    // Paths come only from declared fields. An unknown key or the issue message can contain learner text.
    const issue = result.error.issues[0];
    return {
      error: {
        field: issue.path.join('.') || 'root',
        reason: issue.code,
        ...(issue.code === 'unrecognized_keys' && { extraFields: issue.keys.length }),
      },
    };
  }
  const { concept, blocks: b } = result.data;
  const blocks: MinaStoredBlock[] = [];
  if ('idea' in b) blocks.push({ type: 'idea', md: b.idea });
  if ('example' in b) {
    const { problem, equation, steps, answer } = b.example;
    const eq = equation?.trim();
    blocks.push({
      type: 'example', problem, answer,
      ...(eq && { equation: eq.startsWith('\\') ? '$' + eq + '$' : eq }),
      steps: Object.values(steps).filter((s) => s !== null).map(({ text, why }) => why?.trim() ? { text, why } : { text }),
    });
  }
  if ('check' in b) {
    const { prompt, options: { A, B, C } } = b.check;
    blocks.push({ type: 'check', prompt, options: C === null ? [A, B] : [A, B, C] });
  }
  if ('question' in b) {
    const { stem, options: { A, B, C, D }, answer, explain } = b.question;
    blocks.push({ type: 'question', id: newId(), marks: 1, stem, options: [A, B, C, D], answer, explain });
  }
  return { concept, blocks };
}
