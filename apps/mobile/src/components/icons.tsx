import { useId, type ReactElement } from 'react';
import Svg, { Circle, Defs, G, Mask, Path, Rect } from 'react-native-svg';

/**
 * Foresia's own UI icons, drawn from the mark (a dot with tapered rays fanning out).
 *
 * 24 × 24 grid, 2 px padding. Stroke 1.6 with round caps and joins, thickened at small
 * sizes so it never renders under 1.3 px. The signature: where a line ends in open space
 * it ends as a ray, tapering like the mark's rays; where a glyph has an origin it is the
 * mark's dot (r1.6). Used on one or two strokes per icon, never all of them.
 *
 * Filled variants (current tab, watching) keep the outline and fill the silhouette;
 * inner details are knocked out so nothing shifts by a pixel.
 */

type P = { sw: number; c: string };
type Glyph = { line: (p: P) => ReactElement; fill?: (p: P & { mask: string }) => ReactElement; knock?: (p: P) => ReactElement };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A tapered ray from (x1,y1) to (x2,y2): full width at the start, about 60 % at the tip, over its last 3 px. */
function rayPath(x1: number, y1: number, x2: number, y2: number, w: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  const h = w / 2, h2 = (w * 0.62) / 2;
  const t = Math.max(0, len - 3);
  const tx = x1 + ux * t, ty = y1 + uy * t;
  const pt = (x: number, y: number) => `${r2(x)} ${r2(y)}`;
  return [
    `M${pt(x1 + nx * h, y1 + ny * h)}`,
    `L${pt(tx + nx * h, ty + ny * h)}`,
    `L${pt(x2 + nx * h2, y2 + ny * h2)}`,
    `A${r2(h2)} ${r2(h2)} 0 0 1 ${pt(x2 - nx * h2, y2 - ny * h2)}`,
    `L${pt(tx - nx * h, ty - ny * h)}`,
    `L${pt(x1 - nx * h, y1 - ny * h)}`,
    `A${r2(h)} ${r2(h)} 0 0 1 ${pt(x1 + nx * h, y1 + ny * h)}`,
    'Z',
  ].join(' ');
}


/**
 * A signal arc around (cx, cy): radius r, ±span° about the horizontal, opening right,
 * full width w in the middle and tapering to about 60 % at both tips like the mark's rays.
 */
function arcPath(cx: number, cy: number, r: number, span: number, w: number) {
  const n = 18;
  const len = (Math.PI * r * 2 * span) / 360; // arc length of each half
  const out: string[] = [], back: string[] = [];
  for (let i = 0; i <= n; i++) {
    const a = -span + (2 * span * i) / n;
    const fromTip = ((span - Math.abs(a)) / span) * len;
    const h = (w / 2) * (fromTip >= 3 ? 1 : 0.62 + (0.38 * fromTip) / 3);
    const rad = (a * Math.PI) / 180;
    out.push(`${r2(cx + (r + h) * Math.cos(rad))} ${r2(cy + (r + h) * Math.sin(rad))}`);
    back.unshift(`${r2(cx + (r - h) * Math.cos(rad))} ${r2(cy + (r - h) * Math.sin(rad))}`);
  }
  return `M${out.join(' L')} L${back.join(' L')} Z`;
}

const Signal = ({ sw, c, k = 1 }: P & { k?: number }) => (
  <G>
    <Path d={arcPath(5, 12, 7.6, 40, sw * k)} fill={c} stroke={c} strokeWidth={0.3} strokeLinejoin="round" />
    <Path d={arcPath(5, 12, 12.6, 40, sw * k)} fill={c} stroke={c} strokeWidth={0.3} strokeLinejoin="round" />
  </G>
);

const Ray = ({ x1, y1, x2, y2, sw, c }: { x1: number; y1: number; x2: number; y2: number } & P) => <Path d={rayPath(x1, y1, x2, y2, sw)} fill={c} />;
const Dot = ({ x, y, c, r = 1.6 }: { x: number; y: number; c: string; r?: number }) => <Circle cx={x} cy={y} r={r} fill={c} />;
const S = ({ d, sw, c }: { d: string } & P) => <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none" />;

/** Point at `deg` degrees above the horizontal, `r` from (cx, cy). */
const polar = (cx: number, cy: number, deg: number, r: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)] as const;

// Explore: the mark turned up and to the right. Dot low-left, three rays over 40°.
const EX = { cx: 4.8, cy: 19.2, r0: 3.4, rays: [[22, 15.8], [45, 18], [68, 15.8]] as const };
function wedge(deg: number, r1: number, half = 7) {
  const a = polar(EX.cx, EX.cy, deg - half, EX.r0), b = polar(EX.cx, EX.cy, deg - half, r1), c = polar(EX.cx, EX.cy, deg + half, r1), d = polar(EX.cx, EX.cy, deg + half, EX.r0);
  return `M${r2(a[0])} ${r2(a[1])} L${r2(b[0])} ${r2(b[1])} L${r2(c[0])} ${r2(c[1])} L${r2(d[0])} ${r2(d[1])} Z`;
}

const HOUSE = 'M6.5 9.6 V18.2 Q6.5 20 8.3 20 H15.7 Q17.5 20 17.5 18.2 V9.6';
const ROOF = 'M4.4 10.8 L10.7 5.1 Q12 4 13.3 5.1 L19.6 10.8';
const HOUSE_FILL = 'M6.5 9 L10.7 5.1 Q12 4 13.3 5.1 L17.5 9 V18.2 Q17.5 20 15.7 20 H8.3 Q6.5 20 6.5 18.2 Z';
const STAR = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 3.9 : 8.6;
    const a = -90 + i * 36;
    pts.push(`${r2(12 + r * Math.cos((a * Math.PI) / 180))} ${r2(12.8 + r * Math.sin((a * Math.PI) / 180))}`);
  }
  return `M${pts.join(' L')} Z`;
})();
const TRAY = 'M4.8 13.2 V17.6 Q4.8 19.6 6.8 19.6 H17.2 Q19.2 19.6 19.2 17.6 V13.2';
const CIRCLE = 'M12 3.5 a8.5 8.5 0 1 1 0 17 a8.5 8.5 0 1 1 0 -17';
const HEAD = (cx: number, cy: number, r: number) => `M${cx} ${cy - r} a${r} ${r} 0 1 1 0 ${2 * r} a${r} ${r} 0 1 1 0 ${-2 * r}`;

export const GLYPHS: Record<string, Glyph> = {
  home: {
    line: (p) => <G><S d={ROOF} {...p} /><S d={HOUSE} {...p} /><Ray x1={12} y1={20} x2={12} y2={15.4} {...p} /></G>,
    fill: (p) => <G><Path d={HOUSE_FILL} fill={p.c} mask={`url(#${p.mask})`} /><S d={ROOF} {...p} /><S d={HOUSE} {...p} /></G>,
    knock: (p) => <Path d="M12 20.6 V15.2" stroke="#000" strokeWidth={p.sw * 2} strokeLinecap="round" />,
  },
  explore: {
    // Outer rays are plain strokes; only the middle one tapers (the signature, used once).
    line: (p) => <G><Dot x={EX.cx} y={EX.cy} c={p.c} r={2} />{EX.rays.map(([d, r]) => { const [a, b] = polar(EX.cx, EX.cy, d, EX.r0); const [x, y] = polar(EX.cx, EX.cy, d, r); return d === 45 ? <Ray key={d} x1={a} y1={b} x2={x} y2={y} sw={p.sw * 1.1} c={p.c} /> : <S key={d} d={`M${r2(a)} ${r2(b)} L${r2(x)} ${r2(y)}`} sw={p.sw * 1.1} c={p.c} />; })}</G>,
    fill: (p) => <G><Dot x={EX.cx} y={EX.cy} c={p.c} r={2.1} />{EX.rays.map(([d, r]) => <Path key={d} d={wedge(d, r)} fill={p.c} stroke={p.c} strokeWidth={0.6} strokeLinejoin="round" />)}</G>,
  },
  // The mark sending a signal: its dot, and two short arcs fanning right with tapered tips.
  activity: {
    line: (p) => <G><Dot x={5} y={12} c={p.c} r={2.1} /><Signal {...p} /></G>,
    fill: (p) => <G><Dot x={5} y={12} c={p.c} r={2.7} /><Signal {...p} k={2 / 1.6} /></G>,
  },
  offline: {
    line: (p) => <G><Dot x={5} y={12} c={p.c} r={2.1} /><Signal {...p} /><S d="M4.5 4.5 L19.5 19.5" {...p} /></G>,
  },
  profile: {
    line: (p) => <G><S d={HEAD(12, 8.4, 3.6)} {...p} /><S d="M5.2 20 C5.2 16.3 8.2 13.9 12 13.9 C15.8 13.9 18.8 16.3 18.8 20" {...p} /></G>,
    fill: (p) => <G><Path d={HEAD(12, 8.4, 3.6)} fill={p.c} /><Path d="M5.2 20 C5.2 16.3 8.2 13.9 12 13.9 C15.8 13.9 18.8 16.3 18.8 20 Z" fill={p.c} /><S d={HEAD(12, 8.4, 3.6)} {...p} /><S d="M5.2 20 C5.2 16.3 8.2 13.9 12 13.9 C15.8 13.9 18.8 16.3 18.8 20 Z" {...p} /></G>,
  },
  plus: { line: (p) => <S d="M12 5 V19 M5 12 H19" sw={Math.max(p.sw, 2.0)} c={p.c} /> },
  back: { line: (p) => <G><S d="M11.2 6.6 L5.8 12 L11.2 17.4" {...p} /><Ray x1={5.8} y1={12} x2={17.6} y2={12} {...p} /></G> },
  forward: { line: (p) => <G><S d="M12.8 6.6 L18.2 12 L12.8 17.4" {...p} /><Ray x1={18.2} y1={12} x2={6.4} y2={12} {...p} /></G> },
  'chevron-right': { line: (p) => <S d="M10.2 8.4 L13.8 12 L10.2 15.6" {...p} /> },
  'chevrons-right': { line: (p) => <S d="M7.5 8 L11.5 12 L7.5 16 M13 8 L17 12 L13 16" {...p} /> },
  'chevrons-left': { line: (p) => <S d="M16.5 8 L12.5 12 L16.5 16 M11 8 L7 12 L11 16" {...p} /> },
  close: { line: (p) => <S d="M6.6 6.6 L17.4 17.4 M17.4 6.6 L6.6 17.4" {...p} /> },
  share: { line: (p) => <G><S d={TRAY} {...p} /><S d="M8.6 8 L12 4.6 L15.4 8" {...p} /><S d="M12 12.2 V5" {...p} /><Dot x={12} y={15.4} c={p.c} /></G> },
  deposit: { line: (p) => <G><S d={TRAY} {...p} /><S d="M8.6 11 L12 14.4 L15.4 11" {...p} /><Ray x1={12} y1={14.2} x2={12} y2={4.4} {...p} /></G> },
  withdraw: { line: (p) => <G><S d={TRAY} {...p} /><S d="M8.6 8 L12 4.6 L15.4 8" {...p} /><S d="M12 5 V14.8" {...p} /></G> },
  more: { line: (p) => <G><Dot x={6} y={12} c={p.c} /><Dot x={12} y={12} c={p.c} /><Dot x={18} y={12} c={p.c} /></G> },
  search: { line: (p) => <G><S d={HEAD(10.6, 10.6, 6.3)} {...p} /><Ray x1={15.3} y1={15.3} x2={19.8} y2={19.8} {...p} /></G> },
  settings: {
    line: (p) => <G><S d="M4.2 8.2 H6.6 M11.4 8.2 H19.8 M4.2 15.8 H12.6 M17.4 15.8 H19.8" {...p} /><S d={HEAD(9, 8.2, 2.4)} {...p} /><S d={HEAD(15, 15.8, 2.4)} {...p} /></G>,
    fill: (p) => <G><S d="M4.2 8.2 H6.6 M11.4 8.2 H19.8 M4.2 15.8 H12.6 M17.4 15.8 H19.8" {...p} /><Dot x={9} y={8.2} c={p.c} r={2.4 + p.sw / 2} /><Dot x={15} y={15.8} c={p.c} r={2.4 + p.sw / 2} /></G>,
  },
  watch: {
    line: (p) => <S d={STAR} {...p} />,
    fill: (p) => <G><Path d={STAR} fill={p.c} /><S d={STAR} {...p} /></G>,
  },
  check: { line: (p) => <S d="M5.4 12.6 L9.9 17 L18.6 7.4" {...p} /> },
  'check-circle': { line: (p) => <G><S d={CIRCLE} {...p} /><S d="M8.4 12.3 L11 14.9 L15.8 9.5" {...p} /></G> },
  'x-circle': { line: (p) => <G><S d={CIRCLE} {...p} /><S d="M9.3 9.3 L14.7 14.7 M14.7 9.3 L9.3 14.7" {...p} /></G> },
  'plus-circle': { line: (p) => <G><S d={CIRCLE} {...p} /><S d="M12 8.4 V15.6 M8.4 12 H15.6" {...p} /></G> },
  lock: { line: (p) => <G><Rect x={5.4} y={10.4} width={13.2} height={9.8} rx={2.4} stroke={p.c} strokeWidth={p.sw} fill="none" /><S d="M8.6 10.4 V8 A3.4 3.4 0 0 1 15.4 8 V10.4" {...p} /><Dot x={12} y={15.3} c={p.c} r={1.4} /></G> },
  info: { line: (p) => <G><S d={CIRCLE} {...p} /><Dot x={12} y={8.2} c={p.c} r={1.1} /><S d="M12 11.4 V16.4" {...p} /></G> },
  clock: { line: (p) => <G><S d={CIRCLE} {...p} /><S d="M12 7.6 V12 L15 14" {...p} /></G> },
  calendar: { line: (p) => <G><Rect x={4.4} y={6} width={15.2} height={14} rx={2.6} stroke={p.c} strokeWidth={p.sw} fill="none" /><S d="M4.4 10.4 H19.6 M8.6 3.8 V7.4 M15.4 3.8 V7.4" {...p} /><Dot x={12} y={15.2} c={p.c} r={1.3} /></G> },
  bank: { line: (p) => <G><S d="M4.2 9.2 L12 4.6 L19.8 9.2 Z" {...p} /><S d="M7 12 V16.4 M12 12 V16.4 M17 12 V16.4 M4.6 19.6 H19.4" {...p} /></G> },
  coin: { line: (p) => <G><S d={CIRCLE} {...p} /><S d="M14.5 9.3 C13.9 8.5 13.1 8.1 12 8.1 C10.5 8.1 9.5 8.9 9.5 10 C9.5 12.8 14.6 11.3 14.6 14 C14.6 15.2 13.5 15.9 12 15.9 C10.8 15.9 9.9 15.4 9.3 14.6 M12 6.4 V8.1 M12 15.9 V17.6" {...p} /></G> },
  move: { line: (p) => <G><S d="M5.4 8.6 L8.6 5.4 L11.8 8.6 M8.6 5.6 V18.6" {...p} /><S d="M12.2 15.4 L15.4 18.6 L18.6 15.4 M15.4 18.4 V5.4" {...p} /></G> },
  pause: { line: (p) => <S d="M9 6.6 V17.4 M15 6.6 V17.4" sw={p.sw * 1.15} c={p.c} /> },
  hand: { line: (p) => <S d="M8.2 12.6 V7.4 a1.4 1.4 0 0 1 2.8 0 V11.4 M11 11.4 V5.8 a1.4 1.4 0 0 1 2.8 0 V11.4 M13.8 11.4 V7 a1.4 1.4 0 0 1 2.8 0 V12.2 M16.6 12.2 V9.6 a1.4 1.4 0 0 1 2.8 0 V14 C19.4 17.8 16.8 20.4 13.2 20.4 H12.6 C10.4 20.4 9 19.4 7.7 17.6 L5.3 14.4 C4.7 13.6 4.9 12.6 5.7 12.1 C6.5 11.7 7.4 12 7.9 12.7 L8.2 13.2" {...p} /> },
  scale: { line: (p) => <G><S d="M12 7 V19.6 M8.6 19.6 H15.4 M5.4 8.4 H18.6 M5.4 8.4 L3.6 13.4 M5.4 8.4 L7.2 13.4 M18.6 8.4 L16.8 13.4 M18.6 8.4 L20.4 13.4 M3.6 13.4 A1.8 1.8 0 0 0 7.2 13.4 M16.8 13.4 A1.8 1.8 0 0 0 20.4 13.4" {...p} /><Dot x={12} y={5.2} c={p.c} /></G> },
  users: { line: (p) => <G><S d={HEAD(9.4, 8.8, 3.2)} {...p} /><S d="M3.8 19.6 C3.8 16.2 6.3 14 9.4 14 C12.5 14 15 16.2 15 19.6" {...p} /><S d="M15 5.8 A3 3 0 0 1 15.4 11.7" {...p} /><Ray x1={17.2} y1={14.2} x2={20.4} y2={19.2} {...p} /></G> },
  'trend-up': { line: (p) => <G><S d="M4 16.6 L9.4 11.2 L12.8 14.6 L19.4 8" {...p} /><S d="M15 7.8 H19.6 V12.4" {...p} /></G> },
  'trend-down': { line: (p) => <G><S d="M4 7.4 L9.4 12.8 L12.8 9.4 L19.4 16" {...p} /><S d="M15 16.2 H19.6 V11.6" {...p} /></G> },
  flag: { line: (p) => <G><S d="M6.2 4.6 V20" {...p} /><S d="M6.2 5 H14.8 Q16 5 15.4 6.1 L13.4 9.2 L15.4 12.3 Q16 13.4 14.8 13.4 H6.2" {...p} /></G> },
  mail: { line: (p) => <G><Rect x={3.8} y={5.8} width={16.4} height={12.4} rx={2.4} stroke={p.c} strokeWidth={p.sw} fill="none" /><S d="M4.6 7.4 L12 12.6 L19.4 7.4" {...p} /></G> },
  card: { line: (p) => <G><Rect x={3.8} y={6} width={16.4} height={12} rx={2.4} stroke={p.c} strokeWidth={p.sw} fill="none" /><S d="M3.8 10 H20.2 M7.2 14.6 H10" {...p} /></G> },
  copy: { line: (p) => <G><Rect x={8.4} y={8.4} width={11.4} height={11.4} rx={2.4} stroke={p.c} strokeWidth={p.sw} fill="none" /><S d="M15.6 5.8 V5.6 Q15.6 4.2 14.2 4.2 H5.6 Q4.2 4.2 4.2 5.6 V14.2 Q4.2 15.6 5.6 15.6 H5.8" {...p} /></G> },
  shield: { line: (p) => <G><S d="M12 3.8 L18.8 6.4 V11.4 C18.8 15.6 15.9 18.8 12 20.2 C8.1 18.8 5.2 15.6 5.2 11.4 V6.4 Z" {...p} /><S d="M9.2 12 L11.2 14 L14.8 10.2" {...p} /></G> },
  sparkle: { line: (p) => <Path d="M12 3.6 C12.7 8.4 13.6 10.6 20.4 12 C13.6 13.4 12.7 15.6 12 20.4 C11.3 15.6 10.4 13.4 3.6 12 C10.4 10.6 11.3 8.4 12 3.6 Z" fill={p.c} stroke={p.c} strokeWidth={0.8} strokeLinejoin="round" /> },
};

export type GlyphName = keyof typeof GLYPHS;

/** Draws one glyph. `filled` uses its filled variant when it has one. */
export function Glyph({ name, size, color, filled, weight = 1 }: { name: string; size: number; color: string; filled?: boolean; weight?: number }) {
  const id = `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const g = GLYPHS[name];
  // 1.6 on the 24 grid, never under 1.3 px on screen.
  const sw = Math.max(1.6, (1.3 * 24) / size) * weight;
  const p = { sw, c: color };
  const useFill = filled && g.fill;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {useFill && g.knock ? (
        <Defs>
          <Mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
            <Rect x="0" y="0" width="24" height="24" fill="#fff" />
            {g.knock(p)}
          </Mask>
        </Defs>
      ) : null}
      {useFill ? g.fill!({ ...p, mask: id }) : g.line(p)}
    </Svg>
  );
}
