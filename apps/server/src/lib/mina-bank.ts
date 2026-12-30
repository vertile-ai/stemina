// Ask Mina serves question blocks from the question bank when the conversation has a concept (routes/mina.ts). The
// pure part, without the database, so it is unit-tested (apps/server/test/mina-bank.test.ts).
import type { MinaQuestionFull, QuestionBody, QuestionKind } from '@app/shared';

export interface BankCandidate {
  id: string;
  kind: QuestionKind;
  difficulty: number;
  stem: string;
  body: QuestionBody;
  solution: string;
}

/** A bank question Mina's question block can show as is: single-answer MCQ with four text options and no figure. */
export const fitsMinaBlock = (q: BankCandidate) =>
  q.kind === 'mcq' && q.body.kind === 'mcq' && q.body.options.length === 4 && !q.body.figure && !q.body.optionFigures;

/**
 * The fitting question not shown yet whose predicted P(correct) (`p`, lib/recommend) is closest to the target (0.70, or
 * a step below the previous question for "harder one", score.ts harderTarget; ties at random), or null.
 */
export function pickBankQuestion<T extends BankCandidate & { p: number }>(pool: T[], target: number, shown: Set<string>, rand = Math.random): T | null {
  let best: T | null = null;
  let bestRank = Infinity;
  for (const q of pool) {
    if (shown.has(q.id) || !fitsMinaBlock(q)) continue;
    const rank = Math.abs(q.p - target) + rand() * 0.02;
    if (rank < bestRank) [best, bestRank] = [q, rank];
  }
  return best;
}

/** Mina's stored question block for a bank question (options are already in their shuffled order from the loader),
 * with the predicted P(correct) `p` it was served at. */
export function bankBlock(q: BankCandidate, id: string, p?: number): MinaQuestionFull {
  if (q.body.kind !== 'mcq') throw new Error('Not an MCQ');
  return { type: 'question', id, stem: q.stem, marks: 1, options: q.body.options, answer: q.body.answer, explain: q.solution, bankId: q.id, difficulty: q.difficulty, ...(p == null ? {} : { p }) };
}
