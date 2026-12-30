// Cards, flat like the phone's: surface fill, a 2px line border, radius 20 and no shadow; 24px padding. `hero` is the
// dashboard's "Next step" card: 32px padding (20px on phones).
import type { HTMLAttributes } from 'react';
import { cx } from './cx';

export function Card({ hero, className, ...rest }: HTMLAttributes<HTMLElement> & { hero?: boolean }) {
  return (
    <section
      {...rest}
      className={cx('rounded-(--card-radius) border-(length:--card-border) border-line bg-surface', hero ? 'p-5 sm:p-8' : 'p-6', className)}
    />
  );
}

/** Section heading inside a card: Geist 16/600, not the display face ("Continue", "Fix these first"). */
export function CardTitle({ className, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 {...rest} className={cx('font-sans text-16 font-semibold tracking-normal', className)} />;
}
