// Progress bars: 9px (12px thick), radius 9, on the track. `tone="weak"` for scores under 50, as on the mastery map.
// Always pass a label: the bar is an image to screen readers, and colour is never the only signal.
import { cx } from './cx';

export function Progress({ value, label, tone = 'brand', className, thick }: { value: number; label: string; tone?: 'brand' | 'weak' | 'success'; className?: string; thick?: boolean }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <span role="img" aria-label={label} className={cx('block overflow-hidden rounded-(--progress-radius) bg-track', thick ? 'h-(--progress-thick)' : 'h-(--progress-height)', className)}>
      <span className={cx('block h-full rounded-(--progress-radius)', tone === 'weak' ? 'bg-weak-bg' : tone === 'success' ? 'bg-success' : 'bg-brand')} style={{ width: `${v}%` }} />
    </span>
  );
}
