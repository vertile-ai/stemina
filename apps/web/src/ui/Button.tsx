// A button-styled link. Buttons themselves live in @app/ui/web.
import type { ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { buttonClass } from '@app/ui/web';

type Variant = 'primary' | 'secondary' | 'quiet';
type Size = 'lg' | 'md' | 'sm';

export function ButtonLink({ variant, size, className, ...rest }: LinkProps & { variant?: Variant; size?: Size; children?: ReactNode }) {
  return <Link {...rest} className={buttonClass(variant, size, className)} />;
}
