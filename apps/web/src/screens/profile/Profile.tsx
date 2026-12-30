// The learner's profile and collection.
import { type Me, skinCatalog, skinEnded, skinRuleText } from '@app/shared';
import { type PointerEvent } from 'react';
import { Link } from 'react-router';
import { useMe, useSaveProfile } from '../../app/session';
import { useTheme } from '../../app/theme';
import { Badges } from './Badges';
import { ButtonLink, Card, CompanionAvatar, Icon, LevelBadge, Loading, Progress, cx } from '../../ui';

export default function Profile() {
  const me = useMe();
  if (!me) return <Loading />;
  const p = me.profile;
  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        {p.equippedCompanionId
          ? <CompanionAvatar id={p.equippedCompanionId} size={64} className="rounded-pill bg-inset" />
          : <Icon name="person" className="size-16 rounded-pill bg-inset p-3 text-40 text-muted" />}
        <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1">
          <h1 className="font-sans text-13 font-bold tracking-normal text-brand-ink">My Profile</h1>
          <h2 className="text-20 font-bold break-words sm:text-28">{me.user.name}</h2>
          <span className="text-14 text-muted">
            @{p.handle}
            {p.courseLabel ? ` · ${p.courseLabel}` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-10 items-center gap-1 rounded-12 border border-line bg-surface px-3 text-16 font-bold text-streak">
            <img src="/assets/streak.svg" alt="" width={20} height={20} />
            {p.streakDays}
            <span className="sr-only">day streak</span>
          </span>
          <span className="inline-flex min-h-10 items-center gap-2 rounded-12 border border-line bg-surface px-3 text-14 font-bold">
            <LevelBadge level={p.level.level} />
            {p.level.level}
            <span className="flex flex-col gap-1">
              <span>{p.level.into.toLocaleString()} / {p.level.need.toLocaleString()} XP</span>
              <Progress value={p.level.percent} label={`${p.level.into} of ${p.level.need} XP to level ${p.level.level + 1}`} />
            </span>
          </span>
          <Link to="/mina" title="Reputation (REP) for Mina" className="inline-flex min-h-10 items-center gap-1.5 rounded-12 border border-line bg-surface px-3 text-14 font-bold text-ink no-underline hover:bg-selected">
            <img src="/assets/rep.svg" alt="" width={18} height={18} />
            {p.repBalance.toLocaleString()} REP
          </Link>
          <ButtonLink to="/invites" size="sm">
            <Icon name="person_add" /> Invite your friend
          </ButtonLink>
          <ButtonLink to="/settings" variant="secondary" size="sm">
            <Icon name="settings" /> Settings
          </ButtonLink>
        </div>
      </header>
      <Skins me={me} />
      <Badges />
    </>
  );
}

/** Tilts a card towards the mouse; `.skin-tile` turns the two numbers into the angle and the moving shine. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--tilt-x', String((e.clientX - r.left) / r.width - 0.5));
  e.currentTarget.style.setProperty('--tilt-y', String((e.clientY - r.top) / r.height - 0.5));
}
function untilt(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--tilt-x');
  e.currentTarget.style.removeProperty('--tilt-y');
}

/** The skins as collector cards standing in a display case. */
function Skins({ me }: { me: Me }) {
  const { profile } = me;
  const { choices, releases, latest } = skinCatalog(me.flags?.christmasSkin);
  const save = useSaveProfile();
  const [theme] = useTheme();
  const equipped = profile.skin === 'classic' ? theme : profile.skin;
  const current = choices.find((skin) => skin.id === equipped);
  const locked = releases.filter((s) => profile.skin !== s.id && profile.skinDays[s.id] < s.rule.days);
  return (
    <Card id="skins" aria-labelledby="skins-h" className="skin-case">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="skins-h" className="text-20">Skins</h2>
        <span className="text-14 font-semibold">{choices.length - locked.length} of {choices.length} collected</span>
        <span role="status" className="sr-only">
          {save.isPending ? 'Equipping…' : `${current?.name} equipped`}
        </span>
      </div>
      <ul className="skin-shelf" data-count={choices.length}>
        {choices.map((skin) => {
          const active = skin.id === equipped;
          const lock = locked.find((s) => s.id === skin.id);
          const days = lock ? profile.skinDays[lock.id] : 0;
          const ended = lock && skinEnded(lock.rule);
          const state = lock ? (ended ? 'Ended' : 'Locked') : active ? 'Equipped' : 'Equip';
          return (
            <li key={skin.id}>
              <button type="button" className="skin-tile" data-preview={skin.id} data-track={`profile.skin:${skin.id}`}
                data-locked={lock ? '' : undefined} title={active || lock ? undefined : `Equip ${skin.name}`}
                aria-pressed={active} aria-describedby={lock ? `skin-unlock-${skin.id}` : undefined}
                disabled={active || !!lock || save.isPending} onPointerMove={tilt} onPointerLeave={untilt}
                onClick={() => save.mutate('rule' in skin ? { skin: skin.id } : { skin: 'classic', theme: skin.id })}>
                <span className="skin-art">
                  {!('rule' in skin) && <img src={`/assets/wordmark-${skin.id}.png`} alt="" width={720} height={146} />}
                </span>
                <span className="skin-plate">
                  <span>{skin.name}</span>
                  <Icon name={lock ? 'lock' : active ? 'check_circle' : 'checkroom'} className="text-20" />
                  <span className="sr-only">{state}</span>
                </span>
                {skin.id === latest.id && <span className="skin-new">New</span>}
              </button>
              {lock && (
                <div className="skin-goal">
                  <div className="flex items-center gap-1">
                    {!ended && (
                      <span role="img" aria-label={`${days} of ${lock.rule.days} days toward ${skin.name}`} className="skin-days">
                        {Array.from({ length: lock.rule.days }, (_, i) => <Icon key={i} name={i < days ? 'check' : 'lock'} className={cx('text-16', i < days && 'earned')} />)}
                      </span>
                    )}
                    <a href={`https://stemina.com.au/?skin=${skin.id}`} target="_blank" rel="noreferrer" title={`Preview ${skin.name}`} aria-label={`Preview ${skin.name}`}>
                      <Icon name="visibility" className="text-20" />
                    </a>
                  </div>
                  <span id={`skin-unlock-${skin.id}`}>{ended ? 'Event ended' : skinRuleText(lock.rule)}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {(locked.length > 0 || equipped === 'christmas') && (
        <p className="skin-note">
          {locked.length > 0 && <span>Lessons and finished practice sets count. <Link to="/practice">Start practising</Link></span>}
          {equipped === 'christmas' && <Link to="/companions">See all 12 companion outfits</Link>}
        </p>
      )}
      {save.error && <p role="alert" className="skin-note">{save.error.message}</p>}
    </Card>
  );
}
