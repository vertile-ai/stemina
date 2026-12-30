import { useId } from 'react';
import { DARK as colors } from '../src/tokens';

// Matching silhouettes keep the divider aligned when the sky changes.
export function Landscape({ time, postcard }: { postcard?: boolean; time: 'day' | 'sunset' | 'night' }) {
  const id = useId();
  const night = time === 'night';
  const sunset = time === 'sunset';
  const [sky, horizon, ridge, water, near] = {
    day: [colors.artMaths, colors.atomH, colors.bannerMaths, colors.artChemistry, colors.bannerChemistryEdge],
    sunset: [colors.weak, colors.streak, colors.weakShadow, colors.brand, colors.weakPanel],
    night: [colors.inset, colors.bannerPhysics, colors.bannerPhysicsEdge, colors.bannerMathsEdge, colors.bg],
  }[time];
  return (
    <svg className={postcard ? 'pg-postcard' : 'pg-landscape'} viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor={sky} /><stop offset=".64" stopColor={horizon} />
      </linearGradient>
      <rect width="300" height="200" fill={`url(#${id})`} />
      {night && <path stroke={colors.atomH} strokeLinecap="round" strokeWidth="2"
        d="M36 64h.1M61 18h.1M86 50h.1M114 35h.1M129 79h.1M180 24h.1M192 44h.1M264 52h.1M283 25h.1M160 64h.1" />}
      <circle cx={night ? 223 : 82} cy="76" r={night ? 21 : 35} fill={night ? colors.atomH : sunset ? colors.levelLetter : colors.streak} />
      <path d="M0 112L52 84L104 108L144 80L169 93L205 74L273 110L300 92V130H0Z" fill={ridge} opacity=".5" />
      <path d="M0 90L104 125L133 118L171 100L233 118L300 79V138H0Z" fill={ridge} />
      <path d="M0 128H300V200H0Z" fill={water} />
      <path d="M0 128H300M56 136h50M75 144h51M57 154h28M174 139h54M186 148h21M219 157h34M122 174h28" stroke={horizon} strokeWidth="2" opacity=".68" />
      <path d="M0 109Q32 121 46 132T115 168L156 200H0ZM300 129L263 153L166 200H300Z" fill={near} />
      {[8, 27, 46, 69, 258, 278, 293].map((x, i) => (
        <path key={x} transform={`translate(${x} ${x > 150 ? 169 : 156}) scale(${[1.25, 1, .67, .48, .56, .82, 1.25][i]})`}
          fill={near} d="M0 -72L-10 -45H-6L-15 -28H-9L-20 -6H-2V10H2V-6H20L9 -28H15L6 -45H10Z" />
      ))}
    </svg>
  );
}

const palettes = {
  Orbit: ['#0b1023', '#3442f4', '#95edff', '#eaedff'],
  Echo: ['#150923', '#9046fa', '#ff3e6c', '#ffde63'],
  Wave: ['#051621', '#006a9f', '#49e0c6', '#b6eaff'],
  Alloy: ['#151519', '#898997', '#ffffff', '#37373f'],
  Pearl: ['#f1ede5', '#b6b4b5', '#fffefa', '#aaa9b1'],
  Pulse: ['#100e11', '#ff3522', '#ffab52', '#fff0be'],
};
export type Edition = keyof typeof palettes;

/** Individual filaments follow the same path at different phases. */
export function Print({ title, cover = false }: { title: Edition; cover?: boolean }) {
  const id = useId();
  const [ground, first, middle, last] = palettes[title];
  const metal = title === 'Alloy' || title === 'Pearl';
  return <svg className="pg-print" viewBox="0 0 260 184" preserveAspectRatio="xMidYMid slice" role="img" aria-label={title}>
    <defs>
      <linearGradient id={id} x1="0" y1=".3" x2=".95" y2=".75">
        <stop stopColor={first} /><stop offset=".39" stopColor={middle} /><stop offset=".6" stopColor={last} />
        <stop offset=".76" stopColor={first} /><stop offset="1" stopColor={middle} />
      </linearGradient>
    </defs>
    <rect width="260" height="184" fill={ground} />
    <g stroke={'url(#' + id + ')'} fill="none" strokeLinecap="round">
      {Array.from({ length: metal ? 94 : 52 }, (_, i) => {
        if (title === 'Orbit') return <ellipse key={i} cx={165 + Math.cos(i/11)*20} cy="75" rx={94+i*.54} ry={33+i*.54}
          transform={'rotate(' + (i*2.35 - 70) + ' 165 75)'} strokeWidth=".84" opacity={.3+i/85} />;
        const y = i * (metal ? 2.9 : 1.7) - (metal ? 52 : 0);
        return <path key={i} strokeWidth={metal ? 3 : title === 'Pulse' ? 1.5 : .9} opacity={metal ? .83 : .6+i/147}
          transform={title === 'Wave' ? 'rotate(-19 130 92)' : undefined}
          d={title === 'Pulse'
            ? 'M-20 ' + (90+y) + ' C68 ' + (10+2*y) + ' 105 ' + (169-1.6*y) + ' 165 ' + (70+.3*y) + ' S230 ' + (5+y) + ' 284 ' + (36+.32*y)
            : 'M-36 ' + (36+y) + ' C48 ' + (172+y*1.16) + ' 57 ' + (-94+y*1.18) + ' 136 ' + (63+y*.63) + ' S193 ' + (16+y*1.48) + ' 300 ' + (-20+y*1.36)} />;
      })}
    </g>
    {!cover && <g fill="white">
      <text x="16" y="23" fontSize="9" fontWeight="600" letterSpacing="2">SERIES   /   0{Object.keys(palettes).indexOf(title)+1}</text>
      <text x="16" y="164" fontWeight="650" fontSize="25" letterSpacing="-1">{title}</text>
    </g>}
  </svg>;
}
