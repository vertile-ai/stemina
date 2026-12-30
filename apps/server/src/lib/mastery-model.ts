// The mastery arithmetic, without the database, so it is unit-tested (apps/server/test/mastery.test.ts).
//
// A concept score (0–100) moves toward the evidence by a step that shrinks as evidence grows: early results count
// more, and one bad set late on cannot wipe out weeks of work. Unstarted concepts start from the first evidence.

export interface EvidenceInput {
  /** How well the learner did, 0–1 (marks awarded ÷ marks available, after hint penalties). */
  performance: number;
  /** 1 for a practice question, 0.5 for an Arena round, 0.3 for a lesson check. */
  weight?: number;
  difficulty?: number;
}

/** The step toward the evidence: 1/(n+1), never below 10 %, scaled by weight. */
export const masteryRate = (evidence: number, weight = 1) => Math.max(0.1, 1 / (evidence + 1)) * weight * 0.85;

/** All answers for one concept in a session use the same starting score. Round only at settlement. */
export function sessionScore(before: number | null, evidence: number, answers: EvidenceInput[]): number {
  if (!answers.length) throw new Error('A mastery update needs at least one answer');
  const start = before ?? 50;
  const rate = before == null ? 0.4 : masteryRate(evidence);
  let movement = 0;
  for (const answer of answers) {
    const gap = Math.max(0, Math.min(1, answer.performance)) * 100 - start;
    const difficulty = Math.max(1, Math.min(5, answer.difficulty ?? 3));
    const factor = 1 + Math.sign(gap) * (difficulty - 3) * 0.15;
    movement += gap * Math.min(1, rate * (answer.weight ?? 1) * factor);
  }
  return Math.round(start + movement / answers.length);
}

/** Practice performance: marks ÷ total, less 15 % of the marks per hint used (a hint still leaves most credit). */
export const practicePerformance = (awarded: number, total: number, hintsUsed: number) => (total ? Math.max(0, (awarded / total) * (1 - 0.15 * Math.min(hintsUsed, 3))) : 0);
