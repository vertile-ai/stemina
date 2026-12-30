import { useEffect, useRef, useState } from 'react';
import { IconButton } from './Button';
import { Icon } from './Icon';
import { cx } from './cx';

type ActionProps = { label: string; 'data-track': string };

/** Announce only a successful clipboard write. The original text remains selectable on failure. */
export function CopyButton({ value, label, ...props }: ActionProps & { value: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 1800);
  }
  const copied = status === 'copied';
  return (
    <span className="relative inline-flex">
      <IconButton {...props} tone="action" label={label} title={copied ? 'Copied' : label} onClick={copy}
        className={copied ? 'bg-success/10 text-success hover:bg-success/10 hover:text-success' : undefined}
        icon={copied ? <Icon name="check" className="ui-check text-20" /> : 'content_copy'} />
      <span role="status" className="sr-only">{copied && 'Copied'}</span>
      {status === 'failed' && <span role="alert" className="absolute right-0 bottom-full rounded-8 bg-surface px-2 py-1 text-13 whitespace-nowrap text-weak shadow-float">Copy manually</span>}
    </span>
  );
}

/** A form submitter. The plane leaves only after delivery is confirmed. */
export function SendButton({ label, state, ...props }: ActionProps & { state: 'idle' | 'sending' | 'sent' }) {
  const busy = state === 'sending';
  const sent = state === 'sent';
  return (
    <IconButton {...props} type="submit" tone="brand" label={busy ? 'Sending…' : label} title={sent ? 'Sent' : label}
      disabled={busy} aria-busy={busy} data-state={state}
      className={cx('ui-send relative overflow-hidden disabled:opacity-100', sent && 'bg-success text-bg hover:text-bg')}
      icon={<>
        <Icon name="send" className="ui-plane text-20" />
        {busy && <span aria-hidden className="absolute bottom-1.5 flex gap-1"><i /><i /><i /></span>}
        {sent && <Icon name="check" className="ui-check absolute text-24" />}
      </>} />
  );
}

/** Controlled by the saved reaction, so a rejected vote never lights up. */
export function ReactionButton({ icon, label, pressed, onClick, ...props }: ActionProps & { icon: string; pressed: boolean; onClick: () => void }) {
  return (
    <IconButton {...props} tone="plain" icon={icon} label={label} title={label} aria-pressed={pressed} onClick={onClick}
      className={cx('ui-reaction rounded-12 border', pressed ? 'border-brand bg-selected text-brand-ink' : 'border-line text-muted hover:text-ink')}
      iconClassName={cx('text-20', !pressed && 'ms-outline')} />
  );
}

/** The icon shows the theme the user can switch to. */
export function ThemeButton({ theme, className, ...props }: {
  theme: 'light' | 'dark'; onClick: () => void; disabled?: boolean; className?: string; 'data-track': string;
}) {
  const label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
  return (
    <IconButton {...props} label={label} title={label} data-theme-target={theme === 'light' ? 'dark' : 'light'}
      className={cx('ui-daylight size-12 rounded-12 border border-line-strong text-streak', className)}
      icon={<svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28" fill="currentColor">
        <circle className="ui-disc" cx="14" cy="14" r="6" />
        <path className="ui-rays" d="M14 2v2.5M14 23.5V26M2 14h2.5M23.5 14H26M5.5 5.5l1.8 1.8M20.7 20.7l1.8 1.8M5.5 22.5l1.8-1.8M20.7 7.3l1.8-1.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle className="ui-shadow" cx="18" cy="10" r="8" fill="var(--color-surface)" />
        <path className="ui-star" d="M20 3q.5 4 4 4-3.5.5-4 4-.5-3.5-4-4 3.5 0 4-4" />
      </svg>} />
  );
}

/** Equal-width icon choices with a single moving selection. */
export function IconSegments<K extends string>({ label, items, value, onChange }: {
  label: string; items: { value: K; label: string; icon: string; track: string }[]; value: K; onChange: (value: K) => void;
}) {
  const index = items.findIndex(item => item.value === value);
  return (
    <div role="group" aria-label={label} className="ui-segments relative flex gap-1 rounded-12 border border-line bg-surface p-1">
      {index >= 0 && <span aria-hidden className="pointer-events-none absolute size-10 rounded-8 bg-selected"
        style={{ transform: `translateX(calc(${index} * (100% + var(--spacing))))` }} />}
      {items.map(item => (
        <IconButton key={item.value} data-track={item.track} tone="plain" icon={item.icon} label={item.label} title={item.label}
          aria-pressed={value === item.value} onClick={() => onChange(item.value)}
          className="relative size-10 rounded-8 text-muted hover:text-ink aria-pressed:text-brand-ink"
          iconClassName={cx('text-22', value !== item.value && 'ms-outline')} />
      ))}
    </div>
  );
}
