// Companions: design/play/boards/Companions.dc.html (+ .light, .phone). Twelve companions, earned by learning and never
// sold: four starters, five mastery companions and three legends. Pick one to see its Arena and learning perks;
// carry an owned one, or see how far you are from unlocking a locked one. Data: GET /api/companions (progress is
// recomputed from practice, mastery, streaks, duels and league matches), POST /api/companions/:id/equip, and
// PATCH /api/companions/:id { name } for the learner's own name for a companion (the AI tutor's name while carried).
// Perks of the whole collection: +2% XP per unlocked companion (applied by the server), Mina wears the carried
// companion, and the tutor style of Mina's AI answers (PATCH /api/profile { tutorStyle }).
import { AREA_ICON, DEFAULT_COMPANION_NAME, GO_LABEL, areaLabel, normalizeCompanionName, type CompanionView, type Me, type ProfilePatch, type ProfileView, TUTOR_STYLES, type TutorStyle, xpBoostPercent } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { championPoses } from '../../../../../design/shared/champions';
import { meQuery, useMe } from '../../app/session';
import { useSkin } from '../../app/theme';
import { api, enc } from '../../lib/api';
import { Button, ButtonLink, CompanionArt, CompanionAvatar, ErrorState, Icon, IconButton, Loading, Progress, cx, inputClass } from '../../ui';
import { MinaAvatar } from '../home/Mina';

const areaIcon = (c: CompanionView) => (c.area === 'all' ? 'apps' : AREA_ICON[c.area]);

const STYLE: Record<TutorStyle, { icon: string; name: string; about: string }> = {
  coach: { icon: 'sports', name: 'Coach', about: 'Encouraging, step-by-step hints' },
  socratic: { icon: 'contact_support', name: 'Socratic', about: 'Guiding questions, never the answer first' },
  direct: { icon: 'bolt', name: 'Direct', about: 'The shortest correct explanation' },
};

/** Mina wears the carried companion; the learner picks how her AI answers sound. */
function MinaCard() {
  const me = useMe();
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body: ProfilePatch) => api<ProfileView>('/api/profile', { method: 'PATCH', body }),
    onSuccess: (profile) => qc.setQueryData<Me>(meQuery.queryKey, (m) => (m ? { ...m, profile } : m)),
  });
  const style = save.variables?.tutorStyle ?? me?.profile.tutorStyle ?? 'coach';
  return (
    <section aria-labelledby="mina-h" className="flex flex-col gap-3 rounded-16 border border-line bg-surface p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-14 w-14 flex-none items-center justify-center rounded-12 bg-inset">
          <MinaAvatar size={48} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="mina-h" className="text-16">
            {me?.profile.companionName ?? DEFAULT_COMPANION_NAME}
          </h2>
          <span className="text-14 text-muted">Wears the companion you carry</span>
        </div>
        <div role="radiogroup" aria-label="Tutor style" className="flex gap-2">
          {TUTOR_STYLES.map((s) => (
            <button
              data-track={`companions.tutor_style:${s}`}
              key={s}
              type="button"
              role="radio"
              aria-checked={s === style}
              aria-label={`${STYLE[s].name}: ${STYLE[s].about}`}
              title={STYLE[s].name}
              disabled={save.isPending}
              onClick={() => s !== style && save.mutate({ tutorStyle: s })}
              className={cx('flex h-11 w-11 cursor-pointer items-center justify-center rounded-12 border-2', s === style ? 'border-brand bg-selected text-brand-ink' : 'border-line bg-transparent text-muted hover:border-line-strong')}
            >
              <Icon name={STYLE[s].icon} className="text-22" />
            </button>
          ))}
        </div>
      </div>
      <span className="text-14">
        <strong>{STYLE[style].name}</strong> · {STYLE[style].about}
      </span>
      {save.error && (
        <p role="alert" className="text-14 text-weak">
          {(save.error as Error).message}
        </p>
      )}
    </section>
  );
}

/** The learner's own name for an owned companion; the AI tutor goes by it while this companion is carried. */
function CompanionName({ c }: { c: CompanionView }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  const close = () => {
    save.reset();
    refocus.current = true;
    setDraft(null);
  };
  const save = useMutation({
    // A name equal to the default is no custom name: send null (the server does the same).
    mutationFn: (raw: string) => {
      const name = normalizeCompanionName(raw) === DEFAULT_COMPANION_NAME ? null : raw.trim() || null;
      return api<CompanionView[]>(`/api/companions/${enc(c.id)}`, { method: 'PATCH', body: { name } });
    },
    onSuccess: (list) => {
      qc.setQueryData(['companions'], list);
      qc.invalidateQueries({ queryKey: ['me'] });
      close();
    },
    onError: () => inputRef.current?.focus(),
  });
  useEffect(() => {
    if (draft === null && refocus.current) {
      refocus.current = false;
      renameRef.current?.focus();
    }
  }, [draft]);
  const name = c.customName ?? DEFAULT_COMPANION_NAME;
  return (
    <div className="flex flex-col gap-1">
      {draft === null ? (
        <div className="flex items-center gap-2">
          <Icon name="badge" label="Name" className="text-22 text-muted" />
          <span className="min-w-0 flex-1 text-16 font-semibold">{name}</span>
          <IconButton ref={renameRef} data-track="companions.rename" tone="plain" icon="edit" label={`Rename ${name}`} title="Rename" className="text-muted hover:text-ink" iconClassName="text-20"
            onClick={() => { save.reset(); setDraft(name); }} />
        </div>
      ) : (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
        >
          <label htmlFor="companion-name" className="sr-only">
            Name
          </label>
          <input
            ref={inputRef}
            id="companion-name"
            autoFocus
            maxLength={20}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={DEFAULT_COMPANION_NAME}
            aria-invalid={save.isError || undefined}
            aria-describedby={save.isError ? 'companion-name-error' : undefined}
            className={cx(inputClass, 'min-h-11 min-w-0 flex-1')}
          />
          <IconButton data-track="companions.rename_save" type="submit" tone="brand" icon="check" label="Save name" title="Save" disabled={save.isPending} iconClassName="text-22" />
          <IconButton data-track="companions.rename_cancel" tone="plain" icon="close" label="Cancel" title="Cancel" className="text-muted hover:text-ink" iconClassName="text-22" onClick={close} />
        </form>
      )}
      <span className="text-12 text-muted">Your AI tutor&rsquo;s name while you carry {c.name}</span>
      {save.error && (
        <p id="companion-name-error" role="alert" className="text-14 text-weak">
          {(save.error as Error).message}
        </p>
      )}
    </div>
  );
}

const summerMoves = import.meta.glob<string>('../../../../../design/shared/assets/christmas/moves/*.webp', {
  eager: true, import: 'default', query: '?url',
});

function CompanionPreview({ companion }: { companion: CompanionView }) {
  const skin = useSkin();
  const poses = championPoses(skin);
  const summer = skin === 'christmas' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [index, setIndex] = useState(() => summer && companion.owned ? poses.findIndex(p => p.id === 'action') : 0);
  const pose = poses[index % poses.length]!;
  return (
    <button type="button" data-track="companions.next_pose" className="relative flex size-full cursor-pointer items-center justify-center rounded-12"
      aria-label={`${companion.name}, ${pose.name}. Show next pose`}
      onClick={() => setIndex((index + 1) % poses.length)}>
      {summer && pose.id === 'action' ? (
        <img alt="" width={160} height={160} src={summerMoves[`../../../../../design/shared/assets/christmas/moves/${companion.id}-summer.webp`]} />
      ) : (
        <CompanionArt id={companion.id} size={160} motion={companion.owned || pose.id !== 'idle' ? pose.id : undefined} />
      )}
      <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-pill bg-surface px-2 py-1 text-12 font-semibold text-brand-ink">
        <Icon name="refresh" className="text-16" />Next pose
      </span>
    </button>
  );
}

export default function Companions() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['companions'], queryFn: () => api<CompanionView[]>('/api/companions') });
  const [selId, setSelId] = useState<string | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const equip = useMutation({
    mutationFn: (id: string) => api<CompanionView[]>(`/api/companions/${enc(id)}/equip`, { body: {} }),
    onSuccess: (list) => {
      qc.setQueryData(['companions'], list);
      for (const k of [['me'], ['arena'], ['home']]) qc.invalidateQueries({ queryKey: k });
    },
  });

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const all = q.data;
  const sel = all.find((c) => c.id === selId) ?? all.find((c) => c.equipped) ?? all[0];
  const owned = all.filter((c) => c.owned).length;

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="flex-auto text-20 font-bold sm:text-28">Companions</h1>
        <ButtonLink to="/profile#skins" size="sm" variant="secondary">Skins</ButtonLink>
        <span title="Every companion you unlock adds 2% to the XP you earn" className="flex items-center gap-1 text-14 font-bold text-brand-ink">
          <Icon name="trending_up" className="text-18" />+{xpBoostPercent(owned)}% XP
        </span>
        <span className="text-14 text-muted">
          <span className="num text-20 text-ink">{owned}</span> / {all.length} collected
        </span>
      </header>

      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="All companions" className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          <div role="radiogroup" aria-label="Companion" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
            {all.map((c) => {
              const on = c.id === sel?.id;
              const pct = Math.round((100 * Math.min(c.progress, c.goal)) / Math.max(1, c.goal));
              return (
                <button
                  data-track={`companions.select:${c.id}`}
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={c.owned ? c.name : `${c.name}, locked, ${c.progress} of ${c.goal}`}
                  onClick={() => {
                    setSelId(c.id);
                    preview.current?.scrollIntoView({ block: 'nearest' });
                  }}
                  className={cx('flex min-w-0 cursor-pointer flex-col gap-2 rounded-16 border-2 p-3 text-left text-ink', on ? 'border-brand bg-selected' : 'border-line bg-surface hover:border-line-strong')}
                >
                  <span className="flex h-24 items-center justify-center rounded-12 bg-inset">
                    <CompanionAvatar id={c.id} size={88} locked={!c.owned} />
                  </span>
                  <span className="flex items-center gap-1.5 text-16 font-bold">
                    {c.name}
                    {!c.owned && <Icon name="lock" className="text-16 text-muted" />}
                  </span>
                  <span className="flex items-center gap-1.5 text-12 text-muted">
                    <Icon name={areaIcon(c)} className="text-14" />
                    {c.equipped ? 'Carrying' : c.owned ? areaLabel(c.area) : `${Math.min(c.progress, c.goal)} / ${c.goal}`}
                  </span>
                  {!c.owned && (
                    <span aria-hidden className="h-1.5 rounded-pill bg-track">
                      <span className="block h-1.5 rounded-pill bg-brand" style={{ width: `${pct}%` }} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-14 text-muted">Earned by learning, never sold. Arena bonuses apply after the match.</p>
          <MinaCard />
        </section>

        {sel && (
          <aside aria-labelledby="sel-h" className="order-first flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-16 border border-line bg-surface p-6 sm:order-none">
            <div ref={preview} className="flex h-45 scroll-mt-10 scroll-mb-20 items-center justify-center rounded-12 bg-inset">
              <CompanionPreview key={sel.id} companion={sel} />
            </div>
            <div className="flex flex-col gap-1">
              <h2 id="sel-h" className="text-28 font-bold">
                {sel.name}
              </h2>
              <span className="flex items-center gap-2 text-14 text-muted">
                <Icon name={areaIcon(sel)} className="text-18" />
                <span>
                  {sel.species}, {areaLabel(sel.area)}
                </span>
              </span>
            </div>
            {sel.owned && <CompanionName key={sel.id} c={sel} />}
            <ul className="m-0 flex list-none flex-col p-0">
              <li className="flex min-h-12.25 items-center gap-3 border-t border-track text-14">
                <Icon name="swords" label="Arena" className="text-22 text-muted" />
                {sel.arenaPerk}
              </li>
              <li className="flex min-h-12.25 items-center gap-3 border-t border-track text-14">
                <Icon name="school" label="Learning" className="text-22 text-muted" />
                {sel.learnPerk}
              </li>
            </ul>
            {sel.equipped ? (
              <span className="flex min-h-12 items-center justify-center gap-2 rounded-12 bg-selected text-16 font-semibold text-brand-ink">
                <Icon name="check_circle" className="text-20" />
                Carrying
              </span>
            ) : sel.owned ? (
              <Button data-track="companions.carry" disabled={equip.isPending} onClick={() => equip.mutate(sel.id)}>
                Carry {sel.name}
              </Button>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-14">{sel.howToEarn}</span>
                  <div className="flex items-center gap-3">
                    <Progress value={(100 * Math.min(sel.progress, sel.goal)) / Math.max(1, sel.goal)} label={`${sel.progress} of ${sel.goal}`} className="flex-1" />
                    <span className="num text-14">
                      {Math.min(sel.progress, sel.goal)} / {sel.goal}
                    </span>
                  </div>
                </div>
                <ButtonLink to={sel.goTo} variant="secondary">
                  {(GO_LABEL as Record<string, string>)[sel.goTo] ?? 'Start learning'}
                </ButtonLink>
              </>
            )}
            {equip.error && (
              <p role="alert" className="text-14 text-weak">
                {(equip.error as Error).message}
              </p>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
