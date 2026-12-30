// Loading, error and empty states for screens and cards.
import { ApiError } from '../lib/api';
import { Button, Icon } from '@app/ui/web';

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-40 items-center justify-center text-14 text-muted">
      <span className="sr-only">{label}</span>
      <span aria-hidden className="h-6 w-6 animate-spin rounded-pill border-2 border-track border-t-brand" />
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  // A 404 will not fix itself, so it gets no "Try again"; screens add their own way back.
  const notFound = error instanceof ApiError && error.status === 404;
  const msg = error instanceof ApiError && error.status === 501 ? 'This part of Stemina is still being built.' : (error as Error)?.message || 'Something went wrong.';
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-16 border border-line bg-surface p-8 text-center">
      <Icon name="error" className="text-24 text-weak" />
      <p className="text-14 text-ink-2">{msg}</p>
      {retry && !notFound && (
        <Button data-track="ui.retry" variant="secondary" size="md" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Empty({ icon = 'inbox', title, children }: { icon?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-16 border border-line bg-surface p-8 text-center">
      <Icon name={icon} className="text-24 text-muted" />
      <p className="text-16 font-semibold">{title}</p>
      {children && <div className="text-14 text-ink-2">{children}</div>}
    </div>
  );
}
