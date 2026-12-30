import type { SubjectArea } from '@app/shared';
import { type CSSProperties, useState } from 'react';

const AREAS: SubjectArea[] = ['maths', 'physics', 'chemistry', 'biology'];
const SCENES: Record<SubjectArea, readonly string[]> = {
  maths: ['maths', 'spirals', 'polyhedra', 'mobius', 'tangrams'],
  physics: ['physics', 'prism', 'pendulums', 'magnet', 'ripples'],
  chemistry: ['chemistry', 'crystals', 'glassware', 'lattice', 'chromatography'],
  biology: ['biology', 'eucalyptus', 'swallowtail', 'kelp'],
};
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

/** One subject, picked once per visit from the learner's subjects (all four when none). In development,
 * `?backdrop=chemistry` forces one, for screenshots. */
export function HeroBackdrop({ areas }: { areas: SubjectArea[] }) {
  const [{ area, scene }] = useState(() => {
    const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('backdrop') : null;
    const preview = forced && AREAS.find((a) => SCENES[a].includes(forced));
    if (preview && forced) return { area: preview, scene: forced };
    const pool = areas.length ? areas : AREAS;
    const area = pick(pool);
    return { area, scene: pick(SCENES[area]) };
  });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="hero-glow absolute inset-x-[-15%] top-[8%] h-[80%]" />
      <div className="hero-scene absolute inset-0">
        <div
          data-backdrop={area}
          data-scene={scene}
          className={`hero-scene-art ${COLOUR[area]}`}
          style={{
            '--scene-still': `url(/assets/chat-${scene}.webp)`,
            '--scene-motion': `url(/assets/chat-${scene}-motion.webp)`,
          } as CSSProperties}
        />
      </div>
    </div>
  );
}

const COLOUR: Record<SubjectArea, string> = {
  maths: 'bg-art-maths',
  physics: 'bg-art-physics',
  chemistry: 'bg-art-chemistry',
  biology: 'bg-art-biology',
};
