// The app's Home hero backdrop (apps/web/src/screens/home/HeroBackdrop.tsx): one scene picked at random on each visit,
// drawn in its subject's colour. The art is copied from apps/web/public/assets/chat-*.webp.
import { type CSSProperties, useEffect, useState } from 'react';
import { SkinFilm } from '../../../../design/shared/SkinFilm';
import beach from '../../../../design/shared/assets/christmas/play.webp';
import beachIntro from '../../../../design/shared/assets/christmas/play-intro.mp4';
import beachLoop from '../../../../design/shared/assets/christmas/play-loop.mp4';
import arrival from '../../../web/public/assets/island/arrival.mp4';
import arrivalLoop from '../../../web/public/assets/island/arrival-loop.mp4';
import coast from '../../../web/public/assets/island/coast.webp';
import { useSiteSkin } from '../Skins';
import { ASSETS } from './ui';

const SCENES = {
  'bg-art-maths': ['maths', 'spirals', 'polyhedra', 'mobius', 'tangrams'],
  'bg-art-physics': ['physics', 'prism', 'pendulums', 'magnet', 'ripples'],
  'bg-art-chemistry': ['chemistry', 'crystals', 'glassware', 'lattice', 'chromatography'],
  'bg-art-biology': ['biology', 'eucalyptus', 'swallowtail', 'kelp'],
} as const;
const ALL = Object.entries(SCENES).flatMap(([colour, scenes]) => scenes.map(scene => ({ colour, scene })));

export function HeroBackdrop() {
  const skin = useSiteSkin();
  // Picked after mount: the prerendered page (scripts/prerender.ts) carries no scene, so every visit gets its own.
  const [pick, setPick] = useState<(typeof ALL)[number]>();
  useEffect(() => setPick(ALL[Math.floor(Math.random() * ALL.length)]), []);
  if (skin === 'christmas') return (
    <div className="christmas-beach" aria-hidden>
      <SkinFilm intro={beachIntro} loop={beachLoop} poster={beach} wideOnly />
    </div>
  );
  if (skin === 'island') return (
    <div className="island-arrival" aria-hidden>
      <SkinFilm intro={arrival} loop={arrivalLoop} poster={coast} />
    </div>
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-21 bottom-0 -z-10 overflow-hidden">
      <div className="hero-glow absolute inset-x-[-15%] top-[8%] h-[80%]" />
      <div className="hero-scene absolute inset-0">
        {pick && (
          <div
            data-scene={pick.scene}
            className={`hero-scene-art ${pick.colour}`}
            style={
              {
                '--scene-still': `url(${ASSETS}chat-${pick.scene}.webp)`,
                '--scene-motion': `url(${ASSETS}chat-${pick.scene}-motion.webp)`,
              } as CSSProperties
            }
          />
        )}
      </div>
    </div>
  );
}
