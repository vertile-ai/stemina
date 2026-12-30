import { TIERS } from '@app/shared';

export function LevelBadge({ level }: { level: number }) {
  const mount = TIERS[Math.min(Math.floor(level / 5), TIERS.length - 1)];
  return (
    <span className="flex h-5.5 w-7.5 shrink-0 items-center justify-center">
      <svg width="28" height="28" viewBox="-3 -8.5 36 36" className="badge-mount" data-mount={mount} role="img" aria-label="Level">
        <path fill="var(--level-letter)" d="M7.7 5h3.1l-1.6 6.4h4l-.7 2.6H5.5Zm5.6 0h3.2l.8 5.9L21 5h3.5l-6.1 9h-3.1Z" />
      </svg>
    </span>
  );
}
