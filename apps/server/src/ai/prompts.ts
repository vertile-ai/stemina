// Named system prompts for chat calls (apps/server/src/lib/ai.ts), shared by the Claude and OpenAI-compatible paths.
// Add a markdown file in src/ai/prompts/ to introduce a new prompt; call sites load it by name.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'prompts');
const cache = new Map<string, string>();

/** Load the system prompt stored as `src/ai/prompts/<name>.md`. Names are `[a-z0-9-]+`. */
export function loadPrompt(name: string): string {
  const hit = cache.get(name);
  if (hit !== undefined) return hit;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(name)) throw new Error(`Invalid prompt name: ${name}`);
  const text = readFileSync(join(dir, `${name}.md`), 'utf8').trim();
  if (!text) throw new Error(`Prompt ${name} is empty`);
  cache.set(name, text);
  return text;
}
