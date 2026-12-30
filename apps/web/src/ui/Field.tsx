// Form fields as on the Tutoring board: 48px, 16px text, line border, 12px radius, bg fill.
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { cx } from '@app/ui/web';

export const inputClass = 'min-h-12 w-full rounded-12 border border-line bg-bg px-4 text-16 text-ink placeholder:text-muted';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-14 font-semibold text-ink-2">
      <span>
        {label}
        {hint && <span className="font-normal text-muted"> {hint}</span>}
      </span>
      {children}
    </label>
  );
}

export const Input = ({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) => <input {...rest} className={cx(inputClass, className)} />;

export const TextArea = ({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...rest} className={cx(inputClass, 'resize-y py-3 leading-normal', className)} />
);
