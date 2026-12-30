// The recommender's learner model: Elo / Rasch updated online on every answer (docs/recommender-plan.md section 4).
// Pure arithmetic, unit-tested in apps/server/test/recommend-elo.test.ts; lib/recommend/model.ts reads and writes the state.
//
//   P(correct) = σ(θ_c + θ_k − b_q)
//   θ_k += K_k·(r − P),  θ_c += K_c·(r − P),  b_q −= K_q·(r − P),  K = a / (1 + b·n)
//
// θ_c is the learner's ability in a course, θ_k their offset on one concept, b_q a question's difficulty. n is the
// evidence already counted for that parameter, so early answers move it most.

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** P(correct) for a learner on a question. */
export const pCorrect = (thetaCourse: number, thetaConcept: number, b: number) => sigmoid(thetaCourse + thetaConcept - b);

/**
 * Step sizes K = a / (1 + b·n). The concept offset moves fastest (it is the specific signal); course ability is shared
 * by every concept of the course, so it moves at half that; a question's difficulty pools all learners, so it moves
 * slowly and settles after a few dozen answers.
 */
export const ELO_K = {
  concept: { a: 0.8, b: 0.1 },
  course: { a: 0.4, b: 0.05 },
  question: { a: 0.4, b: 0.05 },
} as const;

export const stepSize = (k: { a: number; b: number }, n: number) => k.a / (1 + k.b * n);

/** The authored 1–5 difficulty as an Elo prior: 3 is even odds for an average learner. */
export const difficultyPrior = (difficulty: number) => 0.8 * (difficulty - 3);

/** Using any hint keeps 70 % of the credit: a hinted right answer is weaker evidence of knowing it. */
export const HINT_DISCOUNT = 0.7;

/** Outcome r in [0, 1]: the marks fraction (1 or 0 for single-mark questions), discounted when hints were used. */
export function outcome(marksAwarded: number, marksTotal: number, hintsUsed: number): number {
  const fraction = marksTotal > 0 ? Math.max(0, Math.min(1, marksAwarded / marksTotal)) : 0;
  return hintsUsed > 0 ? fraction * HINT_DISCOUNT : fraction;
}

export interface EloState {
  thetaCourse: number;
  nCourse: number;
  thetaConcept: number;
  nConcept: number;
  b: number;
  nQuestion: number;
}

/** One answer with outcome r: the new parameters (each n + 1) and the P(correct) predicted before the answer. */
export function eloUpdate(s: EloState, r: number): EloState & { p: number } {
  const p = pCorrect(s.thetaCourse, s.thetaConcept, s.b);
  const err = r - p;
  return {
    p,
    thetaConcept: s.thetaConcept + stepSize(ELO_K.concept, s.nConcept) * err,
    nConcept: s.nConcept + 1,
    thetaCourse: s.thetaCourse + stepSize(ELO_K.course, s.nCourse) * err,
    nCourse: s.nCourse + 1,
    b: s.b - stepSize(ELO_K.question, s.nQuestion) * err,
    nQuestion: s.nQuestion + 1,
  };
}
