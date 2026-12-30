// Pieces the Arena overview, queue and match share: rank emblem, series pips, rank progress, the full-screen top bar.
import { PLACEMENT_GAMES, promoTarget, type CourseRank, type Tier } from '@app/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, DuelIcon, IconButton, Txt } from '../ui';

export function BattleButton(props: ComponentProps<typeof Button>) {
  const { look } = useTheme();
  return look === 'christmas' && !props.disabled
    ? <Button {...props} icon={undefined} leading={<DuelIcon size={34} />} />
    : <Button {...props} />;
}

/** `course` picks the loader while the match opens. */
export const openMatch = (id: string, replace = false, course?: string | null) =>
  router[replace ? 'replace' : 'push']({ pathname: '/arena/[id]', params: course ? { id, course } : { id } });

const RANK: Record<Tier, number> = {
  Bronze: require('../../../web/public/assets/rank-bronze.png'),
  Silver: require('../../../web/public/assets/rank-silver.png'),
  Gold: require('../../../web/public/assets/rank-gold.png'),
  Platinum: require('../../../web/public/assets/rank-platinum.png'),
  Diamond: require('../../../web/public/assets/rank-diamond.png'),
  Master: require('../../../web/public/assets/rank-master.png'),
  Challenger: require('../../../web/public/assets/rank-challenger.png'),
};

/** The tier's emblem; unranked shows Bronze faded, as on the web. Decorative unless `label` is given. */
export function RankBadge({ tier, size, label, locked }: { tier: Tier | null; size: number; label?: string; locked?: boolean }) {
  return (
    <Image source={RANK[tier ?? 'Bronze']} style={{ width: size, height: size, opacity: !tier || locked ? 0.4 : 1 }} contentFit="contain"
      accessible={!!label} accessibilityLabel={label} accessibilityIgnoresInvertColors />
  );
}

export function Pip({ state }: { state: 'win' | 'loss' | 'open' }) {
  const { c } = useTheme();
  return <View style={{ width: 14, height: 14, borderRadius: 999, borderWidth: 2, borderColor: state === 'open' ? c.lineStrong : 'transparent', backgroundColor: state === 'win' ? c.success : state === 'loss' ? c.weak : 'transparent' }} />;
}

/** Placement pips, promotion series pips, or the LP bar. */
export function RankProgress({ c: course }: { c: CourseRank }) {
  const { c } = useTheme();
  const r = course.rank;
  if (r.placement || !r.tier) {
    const p = r.placement ?? { wins: 0, losses: 0, of: PLACEMENT_GAMES };
    const played = p.wins + p.losses;
    return (
      <View style={{ gap: 6, alignItems: 'flex-start' }} accessible accessibilityLabel={`Placements ${played} of ${p.of}: ${p.wins} won, ${p.losses} lost`}>
        <View style={{ flexDirection: 'row', gap: 6 }}>{Array.from({ length: p.of }, (_, i) => <Pip key={i} state={i < p.wins ? 'win' : i < played ? 'loss' : 'open'} />)}</View>
        <Txt size={13} color="ink2">Placements {played} of {p.of}</Txt>
      </View>
    );
  }
  if (r.promo) {
    const played = r.promo.wins + r.promo.losses;
    return (
      <View style={{ gap: 6, alignItems: 'flex-start' }} accessible accessibilityLabel={`Promotion series: ${r.promo.wins} won, ${r.promo.losses} lost. Win 2 to reach ${promoTarget(r)}`}>
        <View style={{ flexDirection: 'row', gap: 6 }}>{[0, 1, 2].map((i) => <Pip key={i} state={i < r.promo!.wins ? 'win' : i < played ? 'loss' : 'open'} />)}</View>
        <Txt size={13} color="ink2">Win 2 to reach {promoTarget(r)}</Txt>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${r.lp} of 100 LP`}>
      <View style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: c.track }}>
        <View style={{ width: `${Math.min(100, r.lp)}%`, height: 8, borderRadius: 999, backgroundColor: c.brand }} />
      </View>
      <Txt size={14} weight="bold">{r.lp} LP</Txt>
    </View>
  );
}

/** Top bar of the queue and match: close (back to the Arena) and optional middle content. */
export function FlowTop({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, zIndex: 4 }}>
      <IconButton icon="close" label="Back to Arena" onPress={onClose} />
      {children}
    </View>
  );
}
