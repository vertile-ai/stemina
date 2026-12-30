// Daily and weekly quests under the dashboard (QUESTS in packages/shared; progress from GET /api/home). A finished
// quest is claimed with POST /api/quests/:key/claim, which grants its XP and REP once.
import type { HomeSummary, QuestClaimResult, QuestView } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, enc } from '../../lib/api';
import { Button, Card, CardTitle, Icon, Progress, cx } from '../../ui';

const unit = (q: QuestView) => (q.key === 'week-minutes' ? ' min' : '');

export function Quests({ h }: { h: HomeSummary }) {
  const qc = useQueryClient();
  const claim = useMutation({
    mutationFn: (key: string) => api<QuestClaimResult>(`/api/quests/${enc(key)}/claim`, { body: {} }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['home'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
  const groups: [string, QuestView[]][] = [
    ['Today', h.quests.filter((q) => q.period === 'day')],
    ['This week', h.quests.filter((q) => q.period === 'week')],
  ];
  const open = h.quests.filter((q) => q.done && !q.claimed).length;
  return (
    <Card aria-labelledby="quests-h" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <CardTitle id="quests-h">Quests</CardTitle>
        {open > 0 && <span className="text-14 font-semibold text-brand-ink">{open} to claim</span>}
      </div>
      <p className="text-14 leading-normal text-ink-2">Earn XP to level up. Each reward also gives you the same amount of REP for Mina.</p>
      <div className="grid grid-cols-1 gap-x-10 gap-y-4 sm:grid-cols-2">
        {groups.map(([label, qs]) => (
          <div key={label} className="flex flex-col">
            <span className="mb-1 text-12 font-semibold text-muted">{label}</span>
            {qs.map((q) => (
              <div key={q.key} className="flex min-h-14.25 items-center gap-3 border-t border-track px-1">
                <Icon name={q.claimed || q.done ? 'check_circle' : 'radio_button_unchecked'} className={cx('text-20', q.done ? 'text-success' : 'text-muted')} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className={cx('text-14 leading-snug font-medium', q.claimed && 'text-muted')}>{q.label}</span>
                  {!q.done && (
                    <span className="flex items-center gap-2 text-12 text-muted">
                      <Progress value={(q.progress / q.goal) * 100} label={`${q.label}: ${q.progress} of ${q.goal}`} className="max-w-32 flex-1" />
                      {q.progress}/{q.goal}
                      {unit(q)}
                    </span>
                  )}
                </span>
                {q.claimed ? (
                  <span className="text-12 font-semibold text-muted">Claimed</span>
                ) : q.done ? (
                  <Button data-track="home.quest_claim" size="sm" disabled={claim.isPending} onClick={() => claim.mutate(q.key)}>
                    Claim +{q.xp} XP
                  </Button>
                ) : (
                  <span className="num shrink-0 text-14 font-bold text-brand-ink">+{q.xp} XP</span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      {claim.error && (
        <p role="alert" className="text-14 font-semibold text-weak">
          {(claim.error as Error).message}
        </p>
      )}
    </Card>
  );
}
