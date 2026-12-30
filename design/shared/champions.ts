// Vite resolves asset URLs for both sites. Only the pose used by an image is downloaded.
const costumes = import.meta.glob<string>('./assets/{classic,christmas}/champions/*.webp', {
  eager: true, import: 'default', query: '?url',
});

const standardPoses = [
  { id: 'idle', name: 'Outfit' },
  { id: 'ready', name: 'Ready' },
  { id: 'action', name: 'Action' },
  { id: 'finish', name: 'Finish' },
] as const;
const christmasPoses = [
  ...standardPoses,
  { id: 'think', name: 'Thinking' },
  { id: 'surf', name: 'Surfing' },
  { id: 'victory', name: 'Victory' },
] as const;
export type ChampionPose = (typeof christmasPoses)[number]['id'];
export type ChampionExpression = 'portrait' | 'focus' | 'encourage' | 'cheering';

export function championPoses(skin: string | undefined) {
  return skin === 'christmas' ? christmasPoses : standardPoses;
}

export function championCostume(skin: string | undefined, id: string, pose: ChampionExpression | ChampionPose = 'idle') {
  const set = skin === 'christmas' ? 'christmas' : 'classic';
  return costumes[`./assets/${set}/champions/${id}-${pose}.webp`];
}
