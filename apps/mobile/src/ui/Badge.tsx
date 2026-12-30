// The web's badge mount (design/shared/assets/badges/mount.svg, one tile per tier) behind a crest, and the subject
// badge: subject core plus level frame on that mount, as apps/web RankBadge and profile/Badges.tsx.
import type { SubjectArea } from '@app/shared';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';

const MOUNT = [
  require('../../assets/badges/mount-0.webp'), require('../../assets/badges/mount-1.webp'), require('../../assets/badges/mount-2.webp'),
  require('../../assets/badges/mount-3.webp'), require('../../assets/badges/mount-4.webp'), require('../../assets/badges/mount-5.webp'),
  require('../../assets/badges/mount-6.webp'), require('../../assets/badges/mount-7.webp'),
];
const TILE: Record<string, number> = { Bronze: 1, Silver: 2, Gold: 3, Platinum: 4, Diamond: 5, Aether: 5, Master: 6, Challenger: 7, Sovereign: 7 };

const CORE: Record<SubjectArea, number> = {
  maths: require('../../assets/badges/badge-core-maths.webp'), physics: require('../../assets/badges/badge-core-physics.webp'),
  chemistry: require('../../assets/badges/badge-core-chemistry.webp'), biology: require('../../assets/badges/badge-core-biology.webp'),
};
// Greyscale cores for locked badges (`magick <core> -colorspace Gray`).
const GREY_CORE: Record<SubjectArea, number> = {
  maths: require('../../assets/grey/core-maths.webp'), physics: require('../../assets/grey/core-physics.webp'),
  chemistry: require('../../assets/grey/core-chemistry.webp'), biology: require('../../assets/grey/core-biology.webp'),
};
const FRAME = [
  require('../../assets/badges/badge-frame-1.webp'), require('../../assets/badges/badge-frame-2.webp'), require('../../assets/badges/badge-frame-3.webp'),
  require('../../assets/badges/badge-frame-4.webp'), require('../../assets/badges/badge-frame-5.webp'),
];

/** Badge levels and the activities each needs, as the web (badges.json and Badges.tsx). */
export const BADGE_LEVELS = ['Bronze', 'Silver', 'Gold', 'Aether', 'Sovereign'] as const;
export const BADGE_GOALS = [1, 5, 10, 25, 50];

/** The mount for a tier or badge level name (none: the plain placement disc), with the crest inside its ornaments. */
export function BadgeMount({ name, size, children }: { name: string | null; size: number; children: ReactNode }) {
  return (
    <View style={{ width: size, height: size }}>
      <Image source={MOUNT[name ? TILE[name] ?? 0 : 0]} style={{ position: 'absolute', width: size, height: size }} contentFit="contain" />
      <View style={{ position: 'absolute', top: size * 0.075, left: size * 0.075, width: size * 0.85, height: size * 0.85 }}>{children}</View>
    </View>
  );
}

/** A subject badge; `level` is 1 to 5, or 0 while locked (grey core, placement disc). Decorative. */
export function SubjectBadge({ area, level, size }: { area: SubjectArea; level: number; size: number }) {
  const inner = size * 0.85;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <BadgeMount name={level ? BADGE_LEVELS[level - 1] : null} size={size}>
        <Image source={level ? CORE[area] : GREY_CORE[area]} style={{ position: 'absolute', width: inner, height: inner, opacity: level ? 1 : 0.7 }} contentFit="contain" />
        {level > 0 && <Image source={FRAME[level - 1]} style={{ position: 'absolute', width: inner, height: inner }} contentFit="contain" />}
      </BadgeMount>
    </View>
  );
}
