// Ask Mina: a full-page tutor chat. Every answer is typed blocks in one teaching pattern: explain (idea), worked
// example, quick check (a question back with option buttons), then a practice question the server marks.
// All text fields are Markdown with KaTeX ($…$) and mhchem (\ce{…}).

export type MinaBlock =
  | { type: 'idea'; md: string }
  | { type: 'example'; problem: string; equation?: string; steps: { text: string; why?: string }[]; answer: string }
  | { type: 'check'; prompt: string; options: string[] }
  /** Multiple choice, 4 options, 1 mark. The answer stays on the server until the learner answers. */
  | { type: 'question'; id: string; stem: string; marks: 1; options: string[] };

/** A question block as the server stores it: with the right option and why, and for a question served from the
 *  bank (instead of the model's), the bank question id, its difficulty (1–5) and the learner's predicted P(correct)
 *  when served (the next "harder one" steps down from it). */
export type MinaQuestionFull = Extract<MinaBlock, { type: 'question' }> & { answer: number; explain: string; bankId?: string; difficulty?: number; p?: number };
/** Blocks as the server stores them. */
export type MinaStoredBlock = Exclude<MinaBlock, { type: 'question' }> | MinaQuestionFull;

/** Leave multipart overhead below the default Vercel Function request limit. */
export const MINA_FILE_BYTES = 4 * 1024 * 1024;

/** POST /api/mina: JSON for text, or multipart with repeated files fields. */
export interface MinaTurnInput {
  text: string;
  conversationId?: string;
}

export interface MinaTurn {
  conversationId: string;
  messageId: string;
  blocks: MinaBlock[];
  /** REP charged for this answer. */
  repCost: number;
  repBalance: number;
}

/** Errors of POST /api/mina and POST /api/mina/aside: no AI configured (503), no REP (402), a failed call (502). */
export const MINA_ERRORS = {
  unavailable: 'Mina isn’t available right now.',
  needsRep: 'You’re out of REP. Earn more in Practice to ask Mina.',
  failed: 'Mina couldn’t answer. Try again.',
} as const;

/** POST /api/mina/questions/:id/answer */
export interface MinaAnswerInput {
  choice: number;
}

export interface MinaAnswerResult {
  correct: boolean;
  answer: number;
  explain: string;
}

/** What the learner sees: question blocks without the answer and explanation. */
export const publicMinaBlocks = (blocks: MinaStoredBlock[]): MinaBlock[] =>
  blocks.map((b) => (b.type === 'question' ? { type: 'question', id: b.id, stem: b.stem, marks: 1, options: b.options } : b));
