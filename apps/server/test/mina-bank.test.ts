// Ask Mina's bank questions: picking by predicted P(correct) (src/lib/mina-bank.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QuestionBody } from '@app/shared';
import { type BankCandidate, bankBlock, pickBankQuestion } from '../src/lib/mina-bank';

const mcq = (id: string, difficulty: number, body: Partial<Extract<QuestionBody, { kind: 'mcq' }>> = {}): BankCandidate => ({
  id,
  kind: 'mcq',
  difficulty,
  stem: `Stem ${id}`,
  body: { kind: 'mcq', options: ['a', 'b', 'c', 'd'], answer: 2, ...body },
  solution: `Why ${id}`,
});

test('pickBankQuestion takes the unseen question that fits the block with P(correct) closest to the target', () => {
  const pool = [
    { ...mcq('hard', 5), p: 0.35 },
    { ...mcq('shown', 2), p: 0.7 },
    { ...mcq('figure', 2, { figure: { alt: 'x', items: [] } as never }), p: 0.7 },
    { ...mcq('three', 2, { options: ['a', 'b', 'c'] }), p: 0.7 },
    { ...mcq('numeric', 2), kind: 'numeric' as const, body: { kind: 'numeric' as const, answer: 1 }, p: 0.7 },
    { ...mcq('near', 3), p: 0.6 },
  ];
  assert.equal(pickBankQuestion(pool, 0.7, new Set(['shown']))?.id, 'near');
  assert.equal(pickBankQuestion(pool, 0.5, new Set(['near']))?.id, 'hard');
  assert.equal(pickBankQuestion(pool.slice(1, 5), 0.7, new Set(['shown'])), null);
});

test('bankBlock keeps the answer, explanation and bank id for marking', () => {
  assert.deepEqual(bankBlock(mcq('q1', 3), 'block-1'), {
    type: 'question', id: 'block-1', stem: 'Stem q1', marks: 1, options: ['a', 'b', 'c', 'd'], answer: 2, explain: 'Why q1', bankId: 'q1', difficulty: 3,
  });
});
