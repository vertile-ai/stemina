// Buttons, drawn flat like the phone's (../native/Button.tsx):
//  primary   one solid colour on a 4px darker edge (3px md and sm)
//  secondary the surface, a 2px line border and a thicker 4px line bottom
//  quiet     text only
//  disabled  a track face, muted text, no edge
// Pressing moves the face down onto its edge in 70ms; the edge stays put, so the outer size never changes. Height: lg 52,
// md 44, sm 36, plus the edge. Sizes and edges are CSS variables from tokens.ts (theme.css).
import type { ButtonHTMLAttributes, ComponentProps, ReactElement } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

type Variant = 'primary' | 'secondary' | 'quiet';
type Size = 'lg' | 'md' | 'sm';
type Tone = 'brand' | 'success' | 'weak';

// Ignore the app's active transform so the button travels only the depth of its edge.
const base = 'ui-press inline-flex items-center justify-center gap-2 py-1.5 font-bold no-underline cursor-pointer select-none transform-none disabled:cursor-not-allowed disabled:text-muted';
const sizes: Record<Size, string> = {
  lg: 'min-h-(--button-lg-height) rounded-(--button-lg-radius) px-(--button-lg-padding) text-(length:--button-lg-font)',
  md: 'min-h-(--button-md-height) rounded-(--button-md-radius) px-(--button-md-padding) text-(length:--button-md-font)',
  sm: 'min-h-(--button-sm-height) rounded-(--button-sm-radius) px-(--button-sm-padding) text-(length:--button-sm-font)',
};
// The face sits on its edge (margin keeps the room); pressed or disabled, it sinks onto it.
const sink: Record<Size, string> = {
  lg: 'mb-(--button-lg-edge) active:translate-y-(--button-lg-edge) disabled:translate-y-(--button-lg-edge)',
  md: 'mb-(--button-md-edge) active:translate-y-(--button-md-edge) disabled:translate-y-(--button-md-edge)',
  sm: 'mb-(--button-sm-edge) active:translate-y-(--button-sm-edge) disabled:translate-y-(--button-sm-edge)',
};
const fill: Record<Tone, string> = {
  brand: 'bg-brand text-on-brand hover:text-on-brand',
  success: 'bg-success text-bg hover:text-bg',
  weak: 'bg-weak-bg text-bg hover:text-bg',
};
const edge: Record<Tone, Record<Size, string>> = {
  brand: { lg: 'shadow-(--button-edge-brand-lg)', md: 'shadow-(--button-edge-brand-md)', sm: 'shadow-(--button-edge-brand-sm)' },
  success: { lg: 'shadow-(--button-edge-success-lg)', md: 'shadow-(--button-edge-success-md)', sm: 'shadow-(--button-edge-success-sm)' },
  weak: { lg: 'shadow-(--button-edge-weak-lg)', md: 'shadow-(--button-edge-weak-md)', sm: 'shadow-(--button-edge-weak-sm)' },
};
const dead = 'active:shadow-none disabled:bg-track disabled:shadow-none';
const secondary = 'border-2 border-line bg-surface text-ink hover:text-ink shadow-(--button-edge-secondary) mb-(--button-secondary-edge) active:translate-y-(--button-secondary-edge) disabled:translate-y-(--button-secondary-edge) disabled:border-0';

/** A button's classes, for elements that are not a Button (links). `tone` colours a primary button. */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'lg', className?: string, tone: Tone = 'brand') =>
  cx(
    base,
    sizes[size],
    variant === 'primary' && cx(fill[tone], edge[tone][size], sink[size], dead),
    variant === 'secondary' && cx(secondary, dead),
    variant === 'quiet' && 'bg-transparent text-ink-2 hover:text-ink active:bg-track',
    className,
  );

/** `busy` keeps the face and shows a spinner instead of the icon; the button does nothing until it ends. */
export function Button({ variant, size = 'lg', tone, busy, icon, className, children, onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; size?: Size; tone?: Tone; busy?: boolean; icon?: string;
}) {
  return (
    <button type="button" {...rest} aria-busy={busy || undefined} aria-disabled={busy || rest['aria-disabled']}
      onClick={busy ? (e) => e.preventDefault() : onClick} className={buttonClass(variant, size, className, tone)}>
      {busy
        ? <span aria-hidden className="size-5 animate-spin rounded-pill border-2 border-current border-t-transparent" />
        : icon && <Icon name={icon} className={size === 'lg' ? 'text-24' : 'text-20'} />}
      {children}
    </button>
  );
}

const tones = {
  float: 'border-2 border-line bg-surface text-ink',
  soft: 'bg-track text-ink',
  brand: 'bg-brand text-on-brand hover:text-on-brand',
  plain: 'bg-transparent text-ink',
  action: 'lg:size-9 bg-transparent text-ink hover:bg-selected hover:text-brand-ink aria-expanded:bg-selected aria-expanded:text-brand-ink',
};

/** A 44px icon control. `action` fits toolbars at 36px on desktop, keeping the full touch target on phones. */
export function IconButton({ icon, label, tone = 'float', className, iconClassName, ...rest }: Omit<ComponentProps<'button'>, 'children'> & {
  icon: string | ReactElement; label: string; tone?: keyof typeof tones; iconClassName?: string;
}) {
  return (
    <button type="button" title={tone === 'action' ? label : undefined} {...rest} aria-label={label}
      className={cx('ui-press inline-flex size-11 flex-none cursor-pointer select-none items-center justify-center rounded-pill border-0 transform-none motion-safe:enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-40', tones[tone], className)}>
      {typeof icon === 'string' ? <Icon name={icon} className={iconClassName ?? (tone === 'action' ? 'text-20' : 'text-24')} /> : icon}
    </button>
  );
}
