// Material Symbols Rounded, filled, as on the boards (`<span class="ms">name</span>`). Decorative by default;
// pass `label` when the icon alone carries meaning. Size with a text-* class (text-24 for nav, text-20 inline).
import { cx } from './cx';

export function Icon({ name, label, className }: { name: string; label?: string; className?: string }) {
  return (
    <span className={cx('ms', className ?? 'text-20')} data-icon={name} aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      {name}
    </span>
  );
}
