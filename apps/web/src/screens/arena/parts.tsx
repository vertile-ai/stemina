// Pieces shared by the Arena lobby, queue and match screens (design/play/boards/Arena.dc.html).
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, Icon, IconButton, cx } from '../../ui';
import { slug } from '../../ui/Tabs';

/** Segmented control: the board's mode tabs (on surface), question pools and leaderboard scopes (inset). */
export function Seg<K extends string>({
  items,
  value,
  onChange,
  label,
  track,
  role = 'tab',
  inset,
  small,
  stretch,
  className,
}: {
  /** Name for click tracking; defaults to the label ("Arena mode" -> arena_mode). */
  track?: string;
  items: { key: K; label: string; icon?: string; title?: string }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  role?: 'tab' | 'radio';
  inset?: boolean;
  small?: boolean;
  stretch?: boolean;
  className?: string;
}) {
  return (
    <div
      role={role === 'tab' ? 'tablist' : 'radiogroup'}
      aria-label={label}
      className={cx('flex max-w-full gap-1 overflow-x-auto rounded-12 p-1', inset ? 'bg-bg' : 'border border-line bg-surface', className)}
    >
      {items.map((t) => {
        const sel = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            data-track={`${track ?? `seg.${slug(label)}`}:${t.key}`}
            role={role}
            {...(role === 'tab' ? { 'aria-selected': sel } : { 'aria-checked': sel })}
            title={t.title}
            onClick={() => onChange(t.key)}
            className={cx(
              'flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-8 border-0 px-3 text-14 font-semibold',
              small ? 'min-h-9' : 'min-h-10',
              stretch && 'flex-1',
              !inset && 'px-3.5',
              sel ? 'bg-selected text-ink' : 'bg-transparent text-ink-2 hover:text-ink',
            )}
          >
            {t.icon && <Icon name={t.icon} className="text-20" />}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Brand button with the board's two-line label ("Find match" / "Whole course, 5 rounds"). */
export function BigButton({ label, sub, onClick, disabled, className, track }: { track?: string; label: string; sub?: string; onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <Button data-track={track ?? 'arena.big_button'} onClick={onClick} disabled={disabled} className={cx('min-h-14 flex-col gap-0.5', className)}>
      <span className="arena-find">{label}</span>
      {sub && <span className="text-12 font-medium">{sub}</span>}
    </Button>
  );
}

/** Top bar of the full-screen flow: close (back to the Arena) and, in a match, the five round pips. */
export function FlowTop({ children, onClose }: { children?: ReactNode; onClose?: () => void }) {
  const close = 'flex h-11 w-11 flex-none items-center justify-center rounded-12 text-muted hover:text-ink';
  return (
    <header className="mx-auto flex w-full max-w-[880px] items-center gap-4 px-4 py-3 sm:px-6 sm:py-5">
      {onClose ? (
        <IconButton data-track="arena.close" tone="plain" icon="close" label="Back to Arena" onClick={onClose} className="text-muted hover:text-ink" />
      ) : (
        <Link to="/arena" aria-label="Back to Arena" className={close}>
          <Icon name="close" className="text-24" />
        </Link>
      )}
      {children}
    </header>
  );
}

export function FlowBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4 px-4 pt-5 pb-37 sm:px-6 sm:pt-2 sm:pb-12">{children}</div>;
}

/** Big centred card (queue, match found, promoted). */
export function StageCard({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('flex flex-col items-center gap-4 rounded-16 border border-line bg-surface px-6 py-10 text-center', className)}>{children}</section>;
}

export function Spinner() {
  return <span aria-hidden className="h-14 w-14 animate-spin rounded-pill border-4 border-track border-t-brand" />;
}

/** Wall-clock time on the server's clock: `serverNow` from the last response fixes the offset. */
export function useServerClock(serverNow: string | undefined, tickMs = 250) {
  const offset = useRef(0);
  useEffect(() => {
    if (serverNow) offset.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(t);
  }, [tickMs]);
  return now + offset.current;
}

/** "today 4:00 pm", "tomorrow 4:00 pm", "Thu 4:00 pm". */
export function whenLabel(iso: string, now = Date.now()) {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString('en-AU');
  const time = d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }).replace(/\s?([ap])\.?m\.?/i, ' $1m').toLowerCase();
  const today = new Date(now);
  const tomorrow = new Date(now + 86400000);
  const name = day(d) === day(today) ? 'today' : day(d) === day(tomorrow) ? 'tomorrow' : d.toLocaleDateString('en-AU', { weekday: 'short' });
  return `${name} ${time}`;
}

/** "Last seen 2 h ago", "Last seen yesterday". */
export function lastSeenLabel(iso: string | null, now = Date.now()) {
  if (!iso) return 'Offline';
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `Last seen ${Math.max(1, mins)} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `Last seen ${h} h ago`;
  if (h < 48) return 'Last seen yesterday';
  return `Last seen ${Math.round(h / 24)} days ago`;
}

/** "Westbrook High" → "Westbrook", as on the fixture card. */
export const shortSchool = (name: string) => name.replace(/\s+(High|College|Grammar|School|Secondary College|Academy)$/i, '');

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
