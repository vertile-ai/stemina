import { championCostume, type ChampionExpression, type ChampionPose } from '../../../design/shared/champions';
import { useSiteSkin } from './Skins';
import { ASSETS } from './home/ui';

export function Champion({ id, size, pose, className }: { id: string; size: number; pose?: ChampionExpression | ChampionPose; className: string }) {
  const costume = championCostume(useSiteSkin(), id, pose);
  const original = `${ASSETS}comp-${id}${pose === 'portrait' ? '-portrait.webp' : '.png'}`;
  return <img src={costume ?? original} loading="lazy" alt="" width={size} height={size} className={className} />;
}
