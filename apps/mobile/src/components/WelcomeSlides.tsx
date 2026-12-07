import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Svg, { Circle, Defs, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AssetLogo } from './AssetLogo';
import { BrandMark } from './Brand';
import { colors, fonts, space, type } from '@/lib/theme';

/**
 * The welcome screen's swipeable intro. Each slide is a small piece of art in a
 * rounded panel; the Foresia mark is always drawn as-is, and the art goes around it.
 * The user swipes (or taps a dot); nothing auto-advances.
 */

const ART = { a1: '#6AD4B6', a2: '#2F9A80', a3: '#1C5E50', ink: colors.ink } as const;
const PEOPLE: [string, string, string][] = [['M', '#E7E1F7', '#5B3FA8'], ['D', '#FDE8D7', '#B05A1C'], ['S', '#DCEBFB', '#2A5E9E'], ['R', '#F9E1E6', '#A33A55'], ['K', '#E3F3D9', '#3F7A22'], ['J', '#FFF0C9', '#8A6A00'], ['T', '#E0F0F5', '#24707F'], ['L', '#EDE3F8', '#6A3FA0']];

/** Background light for an art panel. */
function Glow({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="wg" cx="15%" cy="100%" rx="120%" ry="95%" fx="15%" fy="100%">
          <Stop offset="0" stopColor="#14423A" stopOpacity="1" />
          <Stop offset="0.55" stopColor="#0E1D19" stopOpacity="1" />
          <Stop offset="1" stopColor="#0B1311" stopOpacity="1" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width={w} height={h} fill="url(#wg)" />
    </Svg>
  );
}

/** Tapered rays from (ox, oy). Abstract light, not the logo. */
function rays(ox: number, oy: number, list: { a: number; len: number; w: number; c: string; o: number }[], r0: number) {
  const rad = (d: number) => (d * Math.PI) / 180;
  return list.map(({ a, len, w, c, o }, i) => {
    const a1 = rad(a - w), a2 = rad(a + w);
    const pts = [[r0 * Math.cos(a1), r0 * Math.sin(a1)], [len * Math.cos(a1), len * Math.sin(a1)], [len * Math.cos(a2), len * Math.sin(a2)], [r0 * Math.cos(a2), r0 * Math.sin(a2)]]
      .map(([x, y]) => `${(ox + x).toFixed(1)},${(oy + y).toFixed(1)}`).join(' ');
    return <Polygon key={i} points={pts} fill={c} opacity={o} />;
  });
}

const Rings = ({ cx, cy, radii }: { cx: number; cy: number; radii: number[] }) => (
  <>{radii.map((r, i) => <Circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke={ART.a2} strokeOpacity={0.5 - i * 0.1} strokeWidth={1} />)}</>
);

/** The mark, centred on (cx, cy), on a soft tile so it reads as the logo. */
function Mark({ cx, cy, size }: { cx: number; cy: number; size: number }) {
  const tile = size * 1.9;
  return (
    <View style={[s.markTile, { left: cx - tile / 2, top: cy - tile / 2, width: tile, height: tile, borderRadius: tile * 0.3 }]}>
      <BrandMark size={size} color={colors.brandBright} />
    </View>
  );
}

function Note({ x, y, w, title, body }: { x: number; y: number; w: number; title: string; body: string }) {
  return (
    <View style={[s.note, { left: x, top: y, width: w }]}>
      <Text style={s.noteTitle}>{title}</Text>
      <Text style={s.noteBody}>{body}</Text>
    </View>
  );
}

function BrandArt({ w, h }: { w: number; h: number }) {
  const cx = w / 2, cy = h * 0.46;
  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}><Rings cx={cx} cy={cy} radii={[78, 124, 172, 222]} /></Svg>
      <Mark cx={cx} cy={cy} size={46} />
      <Text style={[s.word, { top: cy + 62, width: w }]}>Foresia</Text>
    </>
  );
}

function CallArt({ w, h }: { w: number; h: number }) {
  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        {rays(w + 20, h + 20, Array.from({ length: 5 }, (_, i) => ({ a: -160 + i * 13, len: h * 0.62, w: 2.2, c: [ART.a2, ART.a3, ART.a1][i % 3], o: 0.45 })), 40)}
      </Svg>
      <View style={{ position: 'absolute', left: 24, right: 24, top: h * 0.26 }}>
        <Text style={[type.label, { color: colors.muted }]}>You call it</Text>
        <Text style={s.quote}>“AI needs so much power that nuclear makes a comeback.”</Text>
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
          <View style={s.tag}><Text style={s.tagText}>1 year</Text></View>
          <View style={s.tag}><Text style={s.tagText}>Balanced</Text></View>
        </View>
      </View>
    </>
  );
}

/** Holdings as arcs of one ring around the mark; arc length is the weight. */
function PortfolioArt({ w, h }: { w: number; h: number }) {
  const cx = w / 2, cy = h * 0.47, r = Math.min(w, h) * 0.33;
  const holdings: [string, number][] = [['ccj', 35], ['vst', 25], ['gold', 20], ['spy', 12], ['btc', 8]];
  const tones = [ART.a1, ART.a2, '#8FD9C1', ART.a3, '#3FB596'];
  let start = -90;
  const gap = 3;
  const arcs = holdings.map(([id, wt], i) => {
    const sweep = (wt / 100) * 360;
    const a0 = start + gap / 2, a1 = start + sweep - gap / 2;
    start += sweep;
    const p = (a: number) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    const mid = (a0 + a1) / 2, lr = r + 34;
    const lx = cx + lr * Math.cos((mid * Math.PI) / 180), ly = cy + lr * Math.sin((mid * Math.PI) / 180);
    return { id, wt, d: `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`, c: tones[i], lx, ly };
  });
  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Circle cx={cx} cy={cy} r={r - 30} fill="none" stroke={ART.a2} strokeOpacity={0.25} />
        {arcs.map((a) => <Path key={a.id} d={a.d} stroke={a.c} strokeWidth={14} strokeLinecap="round" fill="none" />)}
      </Svg>
      <Mark cx={cx} cy={cy} size={34} />
      {arcs.map((a) => (
        <View key={a.id} style={[s.tip, { left: a.lx - 30, top: a.ly - 12 }]}>
          <AssetLogo id={a.id} size={22} />
          <Text style={s.tipText}>{a.wt}%</Text>
        </View>
      ))}
    </>
  );
}

function AgentArt({ w, h }: { w: number; h: number }) {
  const cx = w / 2, cy = h * 0.47;
  const dot = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [d1x, d1y] = dot(110, -0.9), [d2x, d2y] = dot(160, 2.5), [d3x, d3y] = dot(210, 0.5);
  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Rings cx={cx} cy={cy} radii={[60, 110, 160, 210]} />
        <Circle cx={d1x} cy={d1y} r={6} fill={ART.a1} />
        <Circle cx={d2x} cy={d2y} r={4} fill={ART.a2} />
        <Circle cx={d3x} cy={d3y} r={4} fill={ART.a2} />
      </Svg>
      <Mark cx={cx} cy={cy} size={30} />
      <Note x={w - 188} y={h * 0.14} w={170} title="Uranium +9% this month" body="Move 6% to Cameco?" />
      <Note x={18} y={h * 0.72} w={176} title="New reactor in Texas" body="Good for your call" />
    </>
  );
}

function BackedArt({ w, h }: { w: number; h: number }) {
  const cx = w / 2, cy = h * 0.45, r = Math.min(w, h) * 0.36;
  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Rings cx={cx} cy={cy} radii={[r * 0.55, r]} />
        {PEOPLE.map((_, i) => {
          const a = (i / PEOPLE.length) * Math.PI * 2 - Math.PI / 2;
          return <Path key={i} d={`M${cx + 40 * Math.cos(a)},${cy + 40 * Math.sin(a)} L${cx + (r - 20) * Math.cos(a)},${cy + (r - 20) * Math.sin(a)}`} stroke={ART.a2} strokeOpacity={0.5} strokeWidth={1.2} strokeDasharray="2 5" />;
        })}
      </Svg>
      <Mark cx={cx} cy={cy} size={30} />
      {PEOPLE.map(([l, bg, fg], i) => {
        const a = (i / PEOPLE.length) * Math.PI * 2 - Math.PI / 2;
        return (
          <View key={l} style={[s.person, { left: cx + r * Math.cos(a) - 17, top: cy + r * Math.sin(a) - 17, backgroundColor: bg }]}>
            <Text style={[s.personText, { color: fg }]}>{l}</Text>
          </View>
        );
      })}
      <View style={{ position: 'absolute', right: 22, bottom: 20, alignItems: 'flex-end' }}>
        <Text style={s.count}>1,284</Text>
        <Text style={[type.small, { color: colors.muted }]}>back @maya’s call</Text>
      </View>
    </>
  );
}

type Slide = { key: string; title: string; sub: string; Art: (p: { w: number; h: number }) => ReactNode };
const SLIDES: Slide[] = [
  { key: 'brand', title: 'The world is your market', sub: 'Turn what you think will happen into a real portfolio.', Art: BrandArt },
  { key: 'call', title: 'Call what comes next', sub: 'Say it in a sentence, the way you’d tell a friend.', Art: CallArt },
  { key: 'portfolio', title: 'Your view, made real', sub: 'Foresia picks real stocks, crypto and gold that do well if you’re right.', Art: PortfolioArt },
  { key: 'agent', title: 'Never miss a move', sub: 'An agent reads the news and suggests changes. You approve them.', Art: AgentArt },
  { key: 'backed', title: 'Be right. Get backed.', sub: 'When others back your call, you earn a share.', Art: BackedArt },
];

export function WelcomeSlides() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [index, setIndex] = useState(0);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!size.w) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / size.w);
    if (i !== index) setIndex(i);
  };
  const go = (i: number) => ref.current?.scrollTo({ x: i * size.w, animated: true });
  // The art takes what's left after the words.
  const artW = size.w - 20;
  const artH = Math.max(280, size.h - 150);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={{ flex: 1 }}>
        {size.w > 0 &&
          SLIDES.map(({ key, title, sub, Art }, i) => (
            <View key={key} style={{ width: size.w }} accessible accessibilityLabel={`${title}. ${sub}`} accessibilityRole={i === 0 ? 'header' : undefined}>
              <View style={[s.art, { width: artW, height: artH }]}>
                <Glow w={artW} h={artH} />
                <Art w={artW} h={artH} />
              </View>
              <View style={s.text}>
                <Text style={type.display}>{title}</Text>
                <Text style={[type.body, { color: colors.muted, marginTop: space.sm }]}>{sub}</Text>
              </View>
            </View>
          ))}
      </ScrollView>
      <View style={s.dots}>
        {SLIDES.map((sl, i) => (
          <Pressable key={sl.key} onPress={() => go(i)} style={s.dotHit} accessibilityRole="button" accessibilityLabel={`Slide ${i + 1} of ${SLIDES.length}`} accessibilityState={{ selected: i === index }} aria-selected={i === index}>
            <View style={[s.dot, i === index && s.dotOn]} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  art: { marginLeft: 10, marginTop: 10, borderRadius: 36, overflow: 'hidden', borderWidth: 1, borderColor: colors.edge },
  text: { paddingHorizontal: space.xl + 8, paddingTop: space.xl },
  markTile: { position: 'absolute', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 40px rgba(0,0,0,0.5)' },
  word: { position: 'absolute', left: 0, textAlign: 'center', fontFamily: fonts.brand, fontSize: 22, letterSpacing: -0.6, color: colors.ink },
  quote: { fontFamily: fonts.bodyMedium, fontSize: 26, lineHeight: 33, letterSpacing: -0.6, color: colors.ink, marginTop: space.sm },
  tag: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.fill, justifyContent: 'center' },
  tagText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  tip: { position: 'absolute', width: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  tipText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.ink, fontVariant: ['tabular-nums'] },
  note: { position: 'absolute', backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.edge, paddingHorizontal: 12, paddingVertical: 10, boxShadow: '0 14px 30px rgba(0,0,0,0.45)' },
  noteTitle: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, color: colors.ink },
  noteBody: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  person: { position: 'absolute', width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#0E1D19' },
  personText: { fontFamily: fonts.bodySemi, fontSize: 13 },
  count: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 32, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', paddingHorizontal: space.xl + 4 },
  dotHit: { height: 36, paddingHorizontal: 3, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.faint },
  dotOn: { width: 20, backgroundColor: colors.ink },
});
