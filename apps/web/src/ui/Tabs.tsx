// Segmented tabs: the boards' role="tablist" pill (subject switcher on Mastery, mode switcher on Arena,
// leaderboard scope). Selected tab: selected fill, ink text; others ink-2.
import { cx, Icon } from '@app/ui/web';

/** A name for click tracking: "Arena mode" -> arena_mode. */
export const slug = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

export interface TabItem<K extends string> {
  key: K;
  label: string;
  icon?: string;
}

/** `accent`: the selected tab's text is brand-ink (Mastery subject tabs); `hideLabels`: icon-only on phones. */
export function Tabs<K extends string>({ items, value, onChange, label, className, inset, accent, hideLabels, track }: { track?: string; items: TabItem<K>[]; value: K; onChange: (k: K) => void; label: string; className?: string; inset?: boolean; accent?: boolean; hideLabels?: boolean }) {
  return (
    <div role="tablist" aria-label={label} className={cx('flex max-w-full gap-1 overflow-x-auto rounded-12 p-1', inset ? 'bg-bg' : 'border border-line bg-surface', className)}>
      {items.map((t) => {
        const sel = t.key === value;
        return (
          <button data-track={`${track ?? `tab.${slug(label)}`}:${t.key}`}
            key={t.key}
            type="button"
            role="tab"
            aria-selected={sel}
            onClick={() => onChange(t.key)}
            className={cx('flex min-h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-8 border-0 text-14 font-semibold', accent ? 'px-4' : 'px-3.5', sel ? cx('bg-selected', accent ? 'text-brand-ink' : 'text-ink') : 'bg-transparent text-ink-2 hover:text-ink')}
          >
            {t.icon && <Icon name={t.icon} className={hideLabels ? 'text-20' : 'text-18'} />}
            {hideLabels ? <span className="sr-only sm:not-sr-only">{t.label}</span> : t.label}
          </button>
        );
      })}
    </div>
  );
}
