import type { CSSProperties } from 'react';
import { useSkin, useTheme } from '../../app/theme';

// One stroke per trail. Stagger the lengths so the fireworks break into two layers.
const trails = Array.from({ length: 24 }, (_, i) => {
  const angle = i * Math.PI / 12;
  const r = i % 2 ? 65 : 96;
  return `M0 0 L${Math.round(Math.sin(angle) * r)} ${Math.round(Math.cos(angle) * r)}`;
}).join(' ');

export function Fireworks() {
  return (
    <div className="arena-fireworks" aria-hidden="true">
      {[[21, 43, 0], [80, 36, 135], [9, 68, 550], [91, 71, 740], [30, 28, 1100], [70, 30, 1320]].map(([x, y, delay]) => (
        <div key={delay} className="arena-shell" style={{ left: x + '%', top: y + '%', '--launch': delay + 'ms' } as CSSProperties}>
          <svg viewBox="-110 -110 220 220" fill="none" strokeLinecap="round">
            <path d={trails} stroke="currentColor" strokeWidth="5" />
            <path d={trails} stroke="var(--flare)" strokeWidth="3" transform="rotate(7.5) scale(.84)" />
          </svg>
        </div>
      ))}
      {Array.from({ length: 32 }, (_, i) => (
        <i key={i} style={{
          left: (i % 2 ? 100 : 0) + '%',
          '--drift': (i % 2 ? -1 : 1) * (7 + (i * 37) % 85) + 'cqw',
          '--rise': -(100 + (i * 71) % 112) + 'px',
          animationDelay: 220 + (i * 113) % 1150 + 'ms',
        } as CSSProperties} />
      ))}
    </div>
  );
}

export function Victory({ title }: { title: string }) {
  const [theme] = useTheme();
  const skin = useSkin() ?? theme;
  return (
    <div className="arena-victory">
      <Fireworks />
      <img className="arena-cup" src={`/assets/victory-${skin}.webp`} width={448} height={349} alt="" />
      <h1>{title}</h1>
    </div>
  );
}
