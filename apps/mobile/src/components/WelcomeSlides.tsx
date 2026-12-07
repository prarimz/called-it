import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AssetLogo, LogoStack } from './AssetLogo';
import { BrandMark } from './Brand';
import { colors, fonts, space, type } from '@/lib/theme';

/**
 * The welcome screen's swipeable intro. Each slide is a small, moving piece of
 * art in a rounded panel. The Foresia mark is always drawn as-is.
 * Motion runs only on the slide in view, and not at all with Reduce Motion.
 */

const ND = Platform.OS !== 'web';
const PEOPLE: [string, string, string][] = [['M', '#E7E1F7', '#5B3FA8'], ['D', '#FDE8D7', '#B05A1C'], ['S', '#DCEBFB', '#2A5E9E'], ['R', '#F9E1E6', '#A33A55'], ['K', '#E3F3D9', '#3F7A22']];

function useReduceMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then(setR).catch(() => {});
  }, []);
  return r;
}

/** 0 → 1 over `ms`, repeating, while `run` is true. */
function useLoop(run: boolean, ms: number, ease = Easing.linear) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) return;
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: ease, useNativeDriver: ND }));
    loop.start();
    return () => loop.stop();
  }, [run, ms, v, ease]);
  return v;
}

/** 0 → 1 once, after `delay`, each time `run` turns on. */
function useEnter(run: boolean, delay = 0, ms = 500) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) {
      v.setValue(0);
      return;
    }
    const a = Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: ND });
    a.start();
    return () => a.stop();
  }, [run, delay, ms, v]);
  return v;
}

/** The panel's light: one corner glows. */
function Glow({ w, h, at = 'bottom' }: { w: number; h: number; at?: 'bottom' | 'center' }) {
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`g${at}`} cx={at === 'center' ? '50%' : '15%'} cy={at === 'center' ? '42%' : '100%'} rx={at === 'center' ? '75%' : '120%'} ry={at === 'center' ? '55%' : '95%'} fx={at === 'center' ? '50%' : '15%'} fy={at === 'center' ? '42%' : '100%'}>
          <Stop offset="0" stopColor={colors.artGlow} stopOpacity="1" />
          <Stop offset="1" stopColor={colors.art} stopOpacity="1" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width={w} height={h} fill={`url(#g${at})`} />
    </Svg>
  );
}

/** The mark on a soft tile, like an app icon. */
function MarkTile({ size, style }: { size: number; style?: object }) {
  const tile = size * 1.9;
  return (
    <View style={[s.tile, { width: tile, height: tile, borderRadius: tile * 0.3 }, style]}>
      <BrandMark size={size} color={colors.brandBright} />
    </View>
  );
}

// ---------- 1 · A stream of calls ----------
const STREAM: { h: string; text: string; g: string; ids: string[] }[] = [
  { h: 'maya', text: 'Gold hits a record this year', g: '+18.2%', ids: ['gold'] },
  { h: 'devraj', text: 'AI chips keep winning through 2027', g: '+24.6%', ids: ['nvda', 'tsm'] },
  { h: 'sam', text: 'Nuclear makes a comeback', g: '+12.4%', ids: ['ccj', 'vst'] },
  { h: 'rina', text: 'Weight-loss drugs go mainstream', g: '+9.3%', ids: ['lly', 'nvo'] },
  { h: 'kofi', text: 'Bitcoin is a normal part of portfolios', g: '+31.0%', ids: ['btc', 'coin'] },
  { h: 'leah', text: 'Rate cuts lift everything', g: '+6.8%', ids: ['spy', 'gold'] },
];

function StreamCard({ c, w }: { c: (typeof STREAM)[number]; w: number }) {
  return (
    <View style={[s.card, { width: w }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={[s.miniAv, { backgroundColor: colors.accentSoft }]}><Text style={[s.miniAvText, { color: colors.accent }]}>{c.h[0].toUpperCase()}</Text></View>
        <Text style={s.handle}>@{c.h}</Text>
      </View>
      <Text style={s.cardText} numberOfLines={2}>{c.text}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <LogoStack ids={c.ids} size={18} max={2} ring={colors.card} />
        <View style={s.gainPill}><Text style={s.gainText}>{c.g}</Text></View>
      </View>
    </View>
  );
}

function StreamArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const colW = (w - 36) / 2 - 4;
  const cardH = 134; // card + gap, close enough for a seamless loop
  const loopH = STREAM.length * cardH;
  const t = useLoop(active && !still, 26000);
  const up = t.interpolate({ inputRange: [0, 1], outputRange: [0, -loopH] });
  const down = t.interpolate({ inputRange: [0, 1], outputRange: [-loopH, 0] });
  const halo = useLoop(active && !still, 4000, Easing.inOut(Easing.sin));
  const col = (list: typeof STREAM, y: Animated.AnimatedInterpolation<number>, offset: number) => (
    <Animated.View style={{ gap: 12, transform: [{ translateY: still ? -offset : y }] }}>
      {[...list, ...list].map((c, i) => <StreamCard key={i} c={c} w={colW} />)}
    </Animated.View>
  );
  return (
    <>
      <Glow w={w} h={h} at="center" />
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-6deg' }, { scale: 1.08 }] }]}>
        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 12, marginTop: -40, opacity: 0.72 }}>
          {col(STREAM, up, 0)}
          {col([...STREAM.slice(3), ...STREAM.slice(0, 3)], down, 60)}
        </View>
      </View>
      {/* Fade the stream into the panel at the top and bottom. */}
      <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.art} stopOpacity="1" />
            <Stop offset="0.3" stopColor={colors.art} stopOpacity="0" />
            <Stop offset="0.62" stopColor={colors.art} stopOpacity="0" />
            <Stop offset="1" stopColor={colors.art} stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="spot" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={colors.art} stopOpacity="0.95" />
            <Stop offset="1" stopColor={colors.art} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={w} height={h} fill="url(#fade)" />
        <Rect x={w / 2 - 150} y={h * 0.5 - 150} width={300} height={300} fill="url(#spot)" />
      </Svg>
      <Animated.View style={[s.center, { top: h * 0.5 - 61, opacity: halo.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.85, 1] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.03, 1] }) }] }]}>
        <MarkTile size={58} />
      </Animated.View>
    </>
  );
}

// ---------- 2 · Your call, typed ----------
const CALL = 'AI needs so much power that nuclear makes a comeback.';

function CallArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const [n, setN] = useState(still ? CALL.length : 0);
  useEffect(() => {
    if (still) return setN(CALL.length);
    if (!active) return setN(0);
    const t = setInterval(() => setN((x) => (x >= CALL.length ? x : x + 1)), 38);
    return () => clearInterval(t);
  }, [active, still]);
  const done = n >= CALL.length;
  const picks = useEnter(done && active, 250, 600);
  const blink = useLoop(active && !still, 1000);
  return (
    <>
      <Glow w={w} h={h} />
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        {Array.from({ length: 5 }, (_, i) => {
          const a = ((-160 + i * 13) * Math.PI) / 180, b = 2.2 * (Math.PI / 180), ox = w + 20, oy = h + 20, L = h * 0.7;
          const p = [[40 * Math.cos(a - b), 40 * Math.sin(a - b)], [L * Math.cos(a - b), L * Math.sin(a - b)], [L * Math.cos(a + b), L * Math.sin(a + b)], [40 * Math.cos(a + b), 40 * Math.sin(a + b)]].map(([x, y]) => `${ox + x},${oy + y}`).join(' ');
          return <Polygon key={i} points={p} fill={colors.accent} opacity={0.1 + (i % 3) * 0.05} />;
        })}
      </Svg>
      <View style={{ position: 'absolute', left: 24, right: 24, top: h * 0.2 }}>
        <Text style={[type.label, { color: colors.muted }]}>You call it</Text>
        <Text style={s.quote}>
          “{CALL.slice(0, n)}
          {done ? '”' : <Animated.Text style={{ color: colors.accent, opacity: blink.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [1, 1, 0, 0] }) }}>|</Animated.Text>}
        </Text>
        <Animated.View style={{ marginTop: space.xl, gap: space.sm, opacity: picks, transform: [{ translateY: picks.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
          <Text style={[type.meta]}>Foresia picks</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            {[['ccj', 'Cameco'], ['vst', 'Vistra'], ['gold', 'Gold']].map(([id, name]) => (
              <View key={id} style={s.pick}><AssetLogo id={id} size={20} /><Text style={s.pickText}>{name}</Text></View>
            ))}
          </View>
        </Animated.View>
      </View>
    </>
  );
}

// ---------- 3 · Your portfolio, as a ring ----------
const HOLD: [string, string, number][] = [['ccj', 'Cameco', 35], ['vst', 'Vistra', 25], ['gold', 'Gold', 20], ['spy', 'S&P 500', 12], ['btc', 'Bitcoin', 8]];

function Arc({ d, c, run, delay }: { d: string; c: string; run: boolean; delay: number }) {
  const v = useEnter(run, delay, 450);
  const [o, setO] = useState(run ? 0 : 1);
  useEffect(() => {
    const id = v.addListener(({ value }) => setO(value));
    return () => v.removeListener(id);
  }, [v]);
  return <Path d={d} stroke={c} strokeWidth={14} strokeLinecap="round" fill="none" opacity={run ? o : 1} />;
}

function PortfolioArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const cx = w / 2, cy = h * 0.47, r = Math.min(w, h) * 0.32;
  const tones = [colors.accent, '#2F9A80', '#8FD9C1', '#1C5E50', '#3FB596'];
  let start = -90;
  const arcs = HOLD.map(([id, name, wt], i) => {
    const sweep = (wt / 100) * 360, a0 = start + 2, a1 = start + sweep - 2;
    start += sweep;
    const p = (a: number) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    const mid = ((a0 + a1) / 2) * (Math.PI / 180), lr = r + 36;
    return { id, name, wt, i, c: tones[i], d: `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`, lx: cx + lr * Math.cos(mid), ly: cy + lr * Math.sin(mid) };
  });
  const labels = useEnter(active || still, still ? 0 : 900, 500);
  return (
    <>
      <Glow w={w} h={h} at="center" />
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Circle cx={cx} cy={cy} r={r} fill="none" stroke={colors.lineStrong} strokeWidth={14} opacity={0.35} />
        {arcs.map((a) => <Arc key={a.id} d={a.d} c={a.c} run={active && !still} delay={a.i * 160} />)}
      </Svg>
      <View style={[s.center, { top: cy - 34 }]}>
        <Text style={s.ringBig}>5</Text>
        <Text style={type.meta}>holdings</Text>
      </View>
      {arcs.map((a) => (
        <Animated.View key={a.id} style={[s.tip, { left: a.lx - 32, top: a.ly - 12, opacity: labels }]}>
          <AssetLogo id={a.id} size={22} />
          <Text style={s.tipText}>{a.wt}%</Text>
        </Animated.View>
      ))}
    </>
  );
}

// ---------- 4 · The agent, watching ----------
function AgentArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const cx = w / 2, cy = h * 0.47;
  const pulse = useLoop(active && !still, 2600, Easing.out(Easing.quad));
  const n1 = useEnter(active || still, still ? 0 : 500);
  const n2 = useEnter(active || still, still ? 0 : 1300);
  const note = (v: Animated.Value, style: object, title: string, body: string, tone: string) => (
    <Animated.View style={[s.note, style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      <View style={[s.noteDot, { backgroundColor: tone }]} />
      <View style={{ flex: 1 }}>
        <Text style={s.noteTitle}>{title}</Text>
        <Text style={s.noteBody}>{body}</Text>
      </View>
    </Animated.View>
  );
  return (
    <>
      <Glow w={w} h={h} at="center" />
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        {[64, 112, 160, 208].map((rr, i) => <Circle key={rr} cx={cx} cy={cy} r={rr} fill="none" stroke={colors.accent} strokeOpacity={0.28 - i * 0.05} />)}
      </Svg>
      {!still && (
        <Animated.View pointerEvents="none" style={[s.pulse, { left: cx - 60, top: cy - 60, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 3.4] }) }] }]} />
      )}
      <View style={[s.center, { top: cy - 46 }]}><MarkTile size={48} /></View>
      {note(n1, { right: 16, top: h * 0.1, width: 214 }, 'Uranium up 9% this month', 'Move 6% to Cameco?', colors.accent)}
      {note(n2, { left: 16, top: h * 0.72, width: 214 }, 'New reactor in Texas', 'Good for your call', colors.warn)}
    </>
  );
}

// ---------- 5 · You called it ----------
function CalledArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const card = useEnter(active || still, still ? 0 : 100, 600);
  const coins = [useLoop(active && !still, 3200), useLoop(active && !still, 4100), useLoop(active && !still, 3700)];
  const coin = (v: Animated.Value, left: number, y: number, text: string) => (
    <Animated.View style={[s.coin, { left, top: y, opacity: still ? 0 : v.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) }] }]}>
      <Text style={s.coinText}>{text}</Text>
    </Animated.View>
  );
  const cw = Math.min(w - 48, 300);
  const top = Math.max(24, h / 2 - 150);
  return (
    <>
      <Glow w={w} h={h} at="center" />
      <Animated.View style={[s.called, { width: cw, left: (w - cw) / 2, top, opacity: card, transform: [{ scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={s.stamp}><Text style={s.stampText}>✓ Called it</Text></View>
          <Text style={type.meta}>Settled Dec 2026</Text>
        </View>
        <Text style={[type.h2, { marginTop: space.md }]}>Gold hits a record this year</Text>
        <Text style={s.final}>+18.2%</Text>
        <View style={s.sep} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flexDirection: 'row' }}>
            {PEOPLE.map(([l, bg, fg], i) => (
              <View key={l} style={[s.av, { backgroundColor: bg, marginLeft: i ? -8 : 0 }]}><Text style={[s.avText, { color: fg }]}>{l}</Text></View>
            ))}
          </View>
          <Text style={[type.small, { flex: 1 }]}>1,284 backed you</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: space.md }}>
          <Text style={type.small}>You earned</Text>
          <Text style={s.earned}>$46.20</Text>
        </View>
      </Animated.View>
      {coin(coins[0], w - 110, top + 330, '+$1.20')}
      {coin(coins[1], 34, top + 350, '+$0.85')}
      {coin(coins[2], w / 2 - 30, top + 372, '+$2.10')}
    </>
  );
}

type Art = (p: { w: number; h: number; active: boolean; still: boolean }) => ReactNode;
const SLIDES: { key: string; title: string; sub: string; Art: Art }[] = [
  { key: 'stream', title: 'Call what happens next', sub: 'Write a prediction. Foresia turns it into a real portfolio that wins if you’re right.', Art: StreamArt },
  { key: 'call', title: 'Say it like you mean it', sub: 'One sentence, the way you’d tell a friend. We do the rest.', Art: CallArt },
  { key: 'portfolio', title: 'Your view, made real', sub: 'Real stocks, crypto and gold, weighted to match your call.', Art: PortfolioArt },
  { key: 'agent', title: 'Never miss a move', sub: 'An agent reads the news and suggests changes. You approve them.', Art: AgentArt },
  { key: 'called', title: 'Be right. Get backed.', sub: 'When others back your call and it plays out, you earn a share.', Art: CalledArt },
];

export function WelcomeSlides() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [index, setIndex] = useState(0);
  const still = useReduceMotion();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!size.w) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / size.w);
    if (i !== index) setIndex(i);
  };
  const go = (i: number) => ref.current?.scrollTo({ x: i * size.w, animated: true });
  const artW = size.w - 20;
  const artH = Math.max(300, size.h - 158);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={{ flex: 1 }}>
        {size.w > 0 &&
          SLIDES.map(({ key, title, sub, Art }, i) => (
            <View key={key} style={{ width: size.w }} accessible accessibilityLabel={`${title}. ${sub}`} accessibilityRole={i === 0 ? 'header' : undefined}>
              <View style={[s.art, { width: artW, height: artH }]}>
                <Art w={artW} h={artH} active={i === index} still={still} />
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
  art: { marginLeft: 10, marginTop: 10, borderRadius: 36, overflow: 'hidden', borderWidth: 1, borderColor: colors.edge, backgroundColor: colors.art },
  text: { paddingHorizontal: space.xl + 8, paddingTop: space.xl },
  tile: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', boxShadow: colors.shadowFloat },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  wordTop: { position: 'absolute', left: 22, top: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordText: { fontFamily: fonts.brand, fontSize: 17, letterSpacing: -0.4, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.edge, padding: 12, gap: 6, height: 122, justifyContent: 'space-between', boxShadow: colors.shadowCard },
  miniAv: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  miniAvText: { fontFamily: fonts.bodySemi, fontSize: 10 },
  handle: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  cardText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, color: colors.ink },
  gainPill: { paddingHorizontal: 8, height: 22, borderRadius: 7, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  gainText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.gain, fontVariant: ['tabular-nums'] },
  quote: { fontFamily: fonts.bodyMedium, fontSize: 26, lineHeight: 33, letterSpacing: -0.6, color: colors.ink, marginTop: space.sm, minHeight: 132 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingLeft: 7, paddingRight: 12, borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge },
  pickText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  ringBig: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, letterSpacing: -1, color: colors.ink },
  tip: { position: 'absolute', width: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  tipText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.ink, fontVariant: ['tabular-nums'] },
  pulse: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 1.5, borderColor: colors.accent },
  note: { position: 'absolute', flexDirection: 'row', gap: 10, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.edge, paddingHorizontal: 12, paddingVertical: 10, boxShadow: colors.shadowFloat },
  noteDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  noteTitle: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, color: colors.ink },
  noteBody: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  called: { position: 'absolute', backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.edge, padding: space.lg + 2, boxShadow: colors.shadowFloat },
  stamp: { height: 26, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  stampText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
  final: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: colors.gain, marginTop: 4, fontVariant: ['tabular-nums'] },
  sep: { height: 1, backgroundColor: colors.line, marginVertical: space.md },
  av: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card },
  avText: { fontFamily: fonts.bodySemi, fontSize: 11 },
  earned: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink, fontVariant: ['tabular-nums'] },
  coin: { position: 'absolute', height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  coinText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent, fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', paddingHorizontal: space.xl + 4 },
  dotHit: { height: 36, paddingHorizontal: 3, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.faint },
  dotOn: { width: 20, backgroundColor: colors.ink },
});
