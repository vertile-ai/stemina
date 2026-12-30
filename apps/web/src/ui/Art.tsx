// Design assets (apps/web/public/assets, copied from design/play/assets): companions, rank badges, subject worlds.
import { useState } from 'react';
import { type SubjectArea, type Tier, companionImage, companionMotion, rankImage } from '@app/shared';
import { championCostume, type ChampionExpression, type ChampionPose } from '../../../../design/shared/champions';
import { useSkin } from '../app/theme';
import { cx } from '@app/ui/web';

const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function CompanionAvatar({ id, size, className, locked, expression = 'portrait' }: { id: string; size: number; className?: string; locked?: boolean; expression?: ChampionExpression }) {
  const portrait = championCostume(useSkin(), id, expression);
  return <img src={portrait ?? `/assets/comp-${id}-portrait.webp`} alt="" width={size} height={size} className={cx('block object-contain', locked && (portrait ? 'opacity-70' : 'opacity-40 brightness-0'), className)} style={{ width: size, height: size }} />;
}

export function CompanionArt({ id, size = 32, locked, motion, className, alt = '' }: { id: string; size?: number; locked?: boolean; motion?: ChampionPose; className?: string; alt?: string }) {
  const costume = championCostume(useSkin(), id, motion);
  const animated = !costume && (motion === 'idle' || motion === 'victory') && !locked && !reducedMotion ? companionMotion(id, motion) : null;
  const [failed, setFailed] = useState<string | null>(null); // the animated src that failed to load: show the still
  return (
    <img
      src={costume ?? (animated && failed !== animated ? animated : companionImage(id))}
      onError={animated && failed !== animated ? () => setFailed(animated) : undefined}
      loading={animated ? 'lazy' : undefined} // a hero hidden on the phone never downloads its animation
      alt={alt}
      width={size}
      height={size}
      className={cx('block object-contain', locked && !costume && 'opacity-40 brightness-0', className)}
      style={{ width: size, height: size }}
    />
  );
}

export function RankBadge({ tier, size = 32, locked, alt = '', className }: { tier: Tier | null; size?: number; locked?: boolean; alt?: string; className?: string }) {
  return (
    <span data-mount={tier} className={cx('badge-mount', locked && 'grayscale brightness-75', className)} style={{ width: size, height: size }}>
      <img src={rankImage(tier)} alt={alt} className={cx((locked || !tier) && 'opacity-55 grayscale')} />
    </span>
  );
}

const WORLD: Record<SubjectArea, string> = { maths: 'world-maths', physics: 'world-physics', chemistry: 'world-chemistry', biology: 'world-biology' };

export function WorldArt({ area, size = 32, className }: { area: SubjectArea; size?: number; className?: string }) {
  return <img src={`/assets/${WORLD[area]}.png`} alt="" width={size} height={size} className={cx('block object-contain', className)} style={{ width: size, height: size }} />;
}
