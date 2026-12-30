// Selectable cards and chips.
//  ChoiceCard — onboarding options and answer options: 2px border, brand when selected, selected fill, 16px radius.
//  Chip       — tutoring subjects and times: 1px line-strong border, brand when selected.
import type { ReactNode } from 'react';
import { cx, Icon } from '@app/ui/web';

export function ChoiceCard({ selected, onSelect, children, role = 'radio', className, track = 'choice' }: { track?: string; selected: boolean; onSelect: () => void; children: ReactNode; role?: 'radio' | 'checkbox'; className?: string }) {
  return (
    <button data-track={track}
      type="button"
      role={role}
      aria-checked={selected}
      onClick={onSelect}
      className={cx('flex min-h-16 cursor-pointer items-center gap-3 rounded-16 border-2 px-4 py-3 text-left text-ink', selected ? 'border-brand bg-selected' : 'border-line bg-surface hover:border-line-strong', className)}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</span>
      {selected && <Icon name="check_circle" className="text-24 text-brand-ink" />}
    </button>
  );
}

/** `weight="normal"` for the Tutoring board's time chips, which are not bold. */
export function Chip({ selected, onToggle, children, weight = 'semibold', track = 'chip' }: { track?: string; selected: boolean; onToggle: () => void; children: ReactNode; weight?: 'semibold' | 'normal' }) {
  return (
    <button data-track={track}
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={cx('inline-flex min-h-10 cursor-pointer items-center rounded-12 border px-3.5 text-14 text-ink', weight === 'normal' ? 'font-normal' : 'font-semibold', selected ? 'border-brand bg-selected' : 'border-line-strong bg-transparent')}
    >
      {children}
    </button>
  );
}
