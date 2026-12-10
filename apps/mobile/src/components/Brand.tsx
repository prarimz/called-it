import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';
import { colors, fonts } from '@/lib/theme';

/**
 * The Foresia mark: rays fanning forward from a dot. Same geometry as
 * mockups/foresia/final.py (five rays; three below 16px so it stays legible).
 */
const MAIN = { spread: 60, half: 7.5, r0: 0.2, lengths: [0.62, 0.8, 0.9, 0.8, 0.62], dot: 0.095 };
const SMALL = { spread: 48, half: 13, r0: 0.25, lengths: [0.7, 0.88, 0.7], dot: 0.14 };

type Spec = typeof MAIN;

function geometry(g: Spec) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const n = g.lengths.length;
  const rays = g.lengths.map((r1, i) => {
    const a = -g.spread + (2 * g.spread * i) / (n - 1);
    const a1 = rad(a - g.half);
    const a2 = rad(a + g.half);
    return [
      [g.r0 * Math.cos(a1), g.r0 * Math.sin(a1)],
      [r1 * Math.cos(a1), r1 * Math.sin(a1)],
      [r1 * Math.cos(a2), r1 * Math.sin(a2)],
      [g.r0 * Math.cos(a2), g.r0 * Math.sin(a2)],
    ];
  });
  const pts = rays.flat();
  const minX = -g.dot;
  const maxX = Math.max(...pts.map((p) => p[0]));
  const maxY = Math.max(g.dot, ...pts.map((p) => Math.abs(p[1])));
  return { rays, minX, width: maxX - minX, height: maxY * 2, maxY };
}

const GEO = { main: geometry(MAIN), small: geometry(SMALL) };

/** Width / height of the main mark. */
export const BRAND_MARK_ASPECT = GEO.main.width / GEO.main.height;

/** Draw the mark onto a 2D canvas (share image). Left edge at x, vertically centred on cy. */
export function drawBrandMark(ctx: CanvasRenderingContext2D, x: number, cy: number, height: number, color: string) {
  const g = GEO.main;
  const k = height / g.height;
  const ox = x - g.minX * k;
  ctx.save();
  ctx.fillStyle = color;
  for (const r of g.rays) {
    ctx.beginPath();
    r.forEach(([px, py], i) => (i ? ctx.lineTo(ox + px * k, cy + py * k) : ctx.moveTo(ox + px * k, cy + py * k)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ox, cy, MAIN.dot * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return g.width * k;
}

/** `lit`: how many rays are lit, top to bottom (the rest are faint). The shape never changes. */
export function BrandMark({ size = 24, color = colors.brand, small, lit }: { size?: number; color?: string; small?: boolean; lit?: number }) {
  const useSmall = small ?? size < 16;
  const spec = useSmall ? SMALL : MAIN;
  const g = useSmall ? GEO.small : GEO.main;
  const k = 100; // svg units per mark unit
  const vb = `${g.minX * k} ${-g.maxY * k} ${g.width * k} ${g.height * k}`;
  return (
    <View aria-hidden>
      <Svg width={(size * g.width) / g.height} height={size} viewBox={vb}>
        {g.rays.map((r, i) => (
          <Polygon key={i} points={r.map(([x, y]) => `${x * k},${y * k}`).join(' ')} fill={color} opacity={lit === undefined || i < lit ? 1 : 0.18} />
        ))}
        <Circle cx={0} cy={0} r={spec.dot * k} fill={color} />
      </Svg>
    </View>
  );
}

/**
 * The loading indicator: the mark's rays light up one by one (90 ms each), looping, in
 * place of a spinner. Reduce Motion: all lit, still.
 */
export function MarkLoader({ size = 24, color = colors.accent, label = 'Loading' }: { size?: number; color?: string; label?: string }) {
  const [lit, setLit] = useState(1);
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then(setStill).catch(() => {});
  }, []);
  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setLit((n) => (n % 6) + 1), 90);
    return () => clearInterval(t);
  }, [still]);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <BrandMark size={size} color={color} lit={still ? 5 : Math.min(lit, 5)} />
    </View>
  );
}

/** Mark + "Foresia" set in the heading face. `size` is the cap height-ish of the word. */
export function Wordmark({ size = 21, color = colors.ink, markColor = colors.brand }: { size?: number; color?: string; markColor?: string }) {
  return (
    <View style={s.row} accessible accessibilityRole="image" accessibilityLabel="Foresia">
      <BrandMark size={size * 1.05} color={markColor} />
      <Text style={[s.word, { fontSize: size, color, letterSpacing: -size * 0.035 }]}>Foresia</Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  word: { fontFamily: fonts.brand },
});
