import { AREA_COURSES, type ProfileBadges, type SubjectArea } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { levels } from '../../../../../design/shared/assets/badges/badges.json';
import { api } from '../../lib/api';
import { Card, ErrorState, Loading, Progress, RankBadge } from '../../ui';

const goals = [1, 5, 10, 25, 50];

function SubjectBadge({ area, level, size }: { area: SubjectArea; level?: (typeof levels)[number]; size: string }) {
  return (
    <span aria-hidden className={`badge-mount ${size}`} data-mount={level?.name}>
      <img src={`/assets/badge-core-${area}.webp`} className={level ? undefined : 'grayscale opacity-50'} alt="" />
      {level && <img src={`/assets/${level.frame}`} alt="" />}
    </span>
  );
}

export function Badges() {
  const badges = useQuery({ queryKey: ['profile', 'badges'], queryFn: () => api<ProfileBadges>('/api/profile/badges') });
  if (badges.error) return <ErrorState error={badges.error} retry={() => badges.refetch()} />;
  if (!badges.data) return <Loading label="Loading badges" />;
  const { activities, seasons } = badges.data;
  const earned = AREA_COURSES.filter(({ id }) => activities[id] >= goals[0]).length;
  return (
    <Card id="badges" aria-labelledby="badges-h" className="max-lg:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="badges-h" className="text-20">Subject badges</h2>
        <span className="text-14 font-semibold text-ink-2">{earned} of {AREA_COURSES.length} earned</span>
      </div>
      <p className="mt-2 text-14 text-ink-2">Each new lesson, full practice set or Arena match you finish counts towards that subject’s badge.</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {AREA_COURSES.map(({ id, area, shortName }) => {
          const total = activities[id] ?? 0;
          const unlocked = goals.filter((goal) => total >= goal).length;
          const level = levels[unlocked - 1];
          const next = levels[unlocked];
          const goal = goals[unlocked];
          const progress = next ? `${total} / ${goal} to ${next.name}` : 'Max level';
          return (
            <li key={id}>
              <Link to={`/learn/${id}`} data-track={`profile.badge:${area}`} className="flex h-full flex-col items-center rounded-12 border border-line bg-inset px-2 py-3 text-center text-ink no-underline hover:bg-selected lg:px-4">
                <SubjectBadge area={area} level={level} size="w-full max-w-24 lg:max-w-28" />
                <span className="mt-1 text-14 font-bold lg:text-16">{shortName}</span>
                <span className="mb-3 text-12 font-semibold text-ink-2 lg:text-14">{level ? `Lv ${level.level} · ${level.name}` : 'Locked'}</span>
                <Progress className="mt-auto w-full max-w-36" value={next ? 100 * total / goal : 100} label={`${shortName} · ${total} activities`} />
                <span className="mt-1.5 text-12 text-muted">{progress}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <details className="mt-4">
        <summary className="cursor-pointer text-14 font-semibold text-brand-ink">Badge levels</summary>
        <ol className="mt-3 grid gap-1 text-14 lg:grid-cols-5 lg:text-12">
          {levels.map((level, i) => (
            <li key={level.name} className="flex items-center gap-3 lg:flex-col lg:gap-0">
              <SubjectBadge area="maths" level={level} size="w-12 lg:w-full lg:max-w-20" />
              <span className="font-semibold">{level.name}</span>
              <span className="ml-auto text-muted lg:ml-0">{goals[i]} {goals[i] === 1 ? 'activity' : 'activities'}</span>
            </li>
          ))}
        </ol>
      </details>
      {seasons.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <h3 className="text-16">Arena seasons</h3>
          {seasons.map(({ number, tier }) => (
            <span key={number} className="inline-flex items-center gap-2 text-14 font-semibold">
              <RankBadge tier={tier} size={40} />Season {number} · {tier}
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}
