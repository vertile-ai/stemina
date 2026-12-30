// Forgetting: one FSRS card per learner and concept (ts-fsrs, default parameters; docs/recommender-plan.md section 4).
// Each concept touched in a finished practice set is one review, graded from that concept's hint-discounted share of
// marks in the set (the Elo outcome, elo.ts). The card lives on concept_ability.fsrs; the recommender reads its `due`. Arithmetic unit-tested in apps/server/test/recommend-review.test.ts.
import { MASTERY } from '@app/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { type Card, type CardInput, type Grade, Rating, createEmptyCard, fsrs } from 'ts-fsrs';
import { db } from '../../db';
import { conceptAbility } from '../../schema';
import type { Learner } from './calendar-fit';
import { conceptPrior } from './model';

const scheduler = fsrs();

/** The grade of one review from the concept's performance in the set (0–1): < 50% Again, < 70% Hard, < 90% Good, else Easy. */
export const gradeOf = (performance: number): Grade => (performance < 0.5 ? Rating.Again : performance < 0.7 ? Rating.Hard : performance < 0.9 ? Rating.Good : Rating.Easy);

/** The card after one review at `now`; a concept never reviewed starts from an empty card. */
export const reviewCard = (card: CardInput | null, performance: number, now: Date): Card => scheduler.next(card ?? createEmptyCard(now), now, gradeOf(performance)).card;

export interface Review {
  conceptId: string;
  topicId: string;
  /** Hint-discounted marks over marks available across the set's answers on this concept: each answer's Elo outcome
   * (elo.ts `outcome`) weighted by its marks. */
  performance: number;
  /** The concept's mastery once the set is settled. */
  mastery: number;
}

/**
 * Records one review per concept of a finished set. A concept with no concept_ability row yet (its Elo update failed)
 * gets one at its calendar prior. `mastered` only ever turns on.
 */
export async function recordReviews(uid: string, l: Learner, reviews: Review[], now = new Date()) {
  if (!reviews.length) return;
  const rows = await db.select({ conceptId: conceptAbility.conceptId, fsrs: conceptAbility.fsrs }).from(conceptAbility).where(and(eq(conceptAbility.userId, uid), inArray(conceptAbility.conceptId, reviews.map((r) => r.conceptId))));
  const cards = new Map(rows.map((r) => [r.conceptId, r.fsrs]));
  await db
    .insert(conceptAbility)
    .values(
      reviews.map((r) => ({
        userId: uid,
        conceptId: r.conceptId,
        theta: conceptPrior(l, r.topicId, r.conceptId, r.mastery, now),
        fsrs: reviewCard(cards.get(r.conceptId) ?? null, r.performance, now),
        mastered: r.mastery >= MASTERY.MASTERED,
      })),
    )
    .onConflictDoUpdate({
      target: [conceptAbility.userId, conceptAbility.conceptId],
      set: { fsrs: sql`excluded.fsrs`, mastered: sql`${conceptAbility.mastered} or excluded.mastered` },
    });
}
