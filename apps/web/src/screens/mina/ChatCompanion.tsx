import { companionImage, companionMotion } from '@app/shared';
import { useLayoutEffect } from 'react';
import { championCostume } from '../../../../../design/shared/champions';
import { useSkin } from '../../app/theme';
import { useCompanionDrag } from './useCompanionDrag';

const walkers = new Set(['koala', 'platypus', 'quokka', 'echidna', 'penguin', 'wombat', 'possum', 'axolotl', 'dingo', 'kangaroo', 'cockatoo', 'kookaburra']);

export function ChatCompanion({ id, origin, thinking }: { id: string; origin?: DOMRectReadOnly; thinking: boolean }) {
  const drag = useCompanionDrag('chat');
  const skin = useSkin();
  const actor = drag.ref;
  useLayoutEffect(() => {
    if (!actor.current || !origin || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const node = actor.current;
    const dest = node.getBoundingClientRect();
    const x = origin.x + origin.width / 2 - dest.x - dest.width / 2;
    const side = Math.min(origin.width, origin.height);
    // Anchor both poses at the feet, including the letterboxing of the square home artwork.
    const y = origin.y + (origin.height + side) / 2 - dest.bottom;
    const size = side / dest.width;
    const lift = Math.min(70, Math.max(0, origin.y - 12));
    const lean = -Math.sign(x) * 8;
    const pose = (dx: number, dy: number, sx: number, sy: number, angle = 0) =>
      `translate(${dx}px, ${dy}px) rotate(${angle}deg) scale(${sx}, ${sy})`;
    // A short gather, then a continuous arc with a faster descent and a soft landing.
    const frames: Keyframe[] = [
      { offset: 0, transform: pose(x, y, size, size), easing: 'ease-in-out' },
      { offset: .12, transform: pose(x, y, size * 1.05, size * .90), easing: 'ease-out' },
    ];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const arch = 4 * t * (1 - t);
      const scale = size + (1 - size) * t;
      frames.push({
        offset: .16 + .59 * t,
        transform: pose(x * (1 - t), y * (1 - t * t) - lift * arch,
          scale * (.97 + .03 * t), scale * (1.05 - .02 * t), lean * arch),
      });
    }
    frames.push(
      { offset: .81, transform: pose(0, 0, 1.09, .89), easing: 'ease-out' },
      { offset: .90, transform: pose(0, -3, .99, 1.025), easing: 'ease-in-out' },
      { offset: 1, transform: 'none' },
    );
    node.dataset.arriving = '';
    const jump = node.animate(frames, { duration: 920 });
    jump.onfinish = () => { delete node.dataset.arriving; };
    return () => { jump.cancel(); delete node.dataset.arriving; };
  }, [origin, actor]);

  function pose(className: string, action: 'idle' | 'walk' | 'think') {
    const costume = championCostume(skin, id, action === 'walk' ? 'surf' : action);
    const motion = action === 'idle' ? companionMotion(id, action) : `/assets/comp-${id}-${action}.webp`;
    return (
      <picture className={className}>
        {!costume && <source media="(prefers-reduced-motion: no-preference)" srcSet={motion} />}
        <img className="size-full object-contain" src={costume ?? companionImage(id)} alt="" />
      </picture>
    );
  }

  return (
    <div aria-hidden="true" className="companion-lane pointer-events-none mx-auto flex max-w-[760px] justify-center">
      <div className="companion-travel" data-walk={walkers.has(id)} data-thinking={thinking}>
        <div {...drag} className="companion-jump pointer-events-auto relative size-full cursor-grab touch-none select-none active:cursor-grabbing">
          <div className="companion-facing pointer-events-none size-full">
            {pose('companion-rest', 'idle')}
            {walkers.has(id) && pose('companion-step', 'walk')}
            {thinking && pose('companion-ponder absolute inset-0', 'think')}
          </div>
          {thinking && <span className="companion-thought pointer-events-none absolute right-0 flex h-6 w-9 items-center justify-center gap-1 rounded-pill border border-line bg-surface text-brand-ink shadow-float">
            <span /><span /><span />
          </span>}
        </div>
      </div>
    </div>
  );
}
