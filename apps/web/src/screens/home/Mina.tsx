// Shared by the Mina chats (Ask Mina, and the asides in lessons and practice): Mina's avatar, the REP cost note, the
// error line and the hook that refreshes the balance after a paid answer. Every answer comes from an AI model and is
// paid in REP at the model cost (1000 REP = US$1; fractions carry over, so many answers deduct 0 REP).
import { DEFAULT_COMPANION_NAME, minaLook } from '@app/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { ChampionExpression } from '../../../../../design/shared/champions';
import { useMe } from '../../app/session';
import { ApiError } from '../../lib/api';
import { Button, CompanionAvatar, Icon } from '../../ui';

/** Refresh the spendable balance (header, dashboard) after an answer that cost REP. */
export function useRepRefresh() {
  const qc = useQueryClient();
  return (repCost: number | undefined) => {
    if (!repCost) return;
    qc.invalidateQueries({ queryKey: ['me'] });
    qc.invalidateQueries({ queryKey: ['home'] });
  };
}

/** Mina's avatar: the art of the companion the learner carries (minaLook). */
export function MinaAvatar({ size, expression }: { size: number; expression?: ChampionExpression }) {
  const me = useMe();
  return <CompanionAvatar id={minaLook(me?.profile.equippedCompanionId)} size={size} expression={expression} className="flex-none" />;
}

/** The AI tutor's name: the learner's name for the carried companion, else "Mina". */
export function useCompanionName() {
  return useMe()?.profile.companionName ?? DEFAULT_COMPANION_NAME;
}

export function MinaQuestionNotice() {
  return (
    <p className="text-13 leading-normal text-ink-2">
      AI answers use REP. We save your questions and send them to Anthropic in the US. Leave out personal details.{' '}
      <a href="https://stemina.com.au/privacy/#ai-marking-and-mina" target="_blank" rel="noreferrer">AI privacy</a>
    </p>
  );
}

/** A scripted action has no cost field. An AI reply can round to zero REP. */
export function RepCostNote({ cost }: { cost?: number }) {
  if (cost == null) return null;
  return (
    <span className="text-12 text-muted">
      AI answer{cost > 0 && ` · −${cost} REP`}
    </span>
  );
}

/**
 * Why Mina did not answer, in the server's words. No REP (402) links to Practice; a failed call offers Try again.
 * `onRetry` is left out where retrying cannot help (no REP, Mina not configured).
 */
export function MinaError({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const status = error instanceof ApiError ? error.status : 0;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className={className ?? 'flex flex-wrap items-center gap-3'}>
      <p className="text-14 leading-normal text-weak">{message}</p>
      {status === 402 ? (
        <PracticeLink />
      ) : (
        status !== 503 &&
        onRetry && (
          <Button data-track="home.mina_retry" variant="secondary" size="sm" onClick={onRetry}>
            <Icon name="refresh" className="text-18" />
            Try again
          </Button>
        )
      )}
    </div>
  );
}

/** Where to earn REP for Mina. */
export function PracticeLink() {
  return (
    <Link to="/practice" className="flex min-h-10 items-center gap-1.5 text-14 font-semibold no-underline">
      <Icon name="quiz" className="text-18" />
      Practice
    </Link>
  );
}
