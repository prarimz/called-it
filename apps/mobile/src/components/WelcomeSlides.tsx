import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AssetLogo, LogoStack } from './AssetLogo';
import { BrandMark } from './Brand';
import { Avatar } from './ui';
import { colors, fonts, PALETTES, space, type } from '@/lib/theme';
import { useThemeMode } from '@/lib/themeMode';

/**
 * The welcome screen's swipeable intro. Each slide is a small, moving piece of
 * art in a rounded panel. The Foresia mark is always drawn as-is.
 * Motion runs only on the slide in view, and not at all with Reduce Motion.
 */

const ND = Platform.OS !== 'web';
const PEOPLE = ['maya', 'devraj', 'sam', 'rina', 'kofi'];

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
    if (!run) return; // once in, content stays put when you swipe away
    const a = Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: ND });
    a.start();
    return () => a.stop();
  }, [run, delay, ms, v]);
  return v;
}

/** The panel's light: one corner glows. */
function Glow({ w, h, at = 'bottom' }: { w: number; h: number; at?: 'bottom' | 'center' }) {
  const [, theme] = useThemeMode();
  const pal = PALETTES[theme];
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`g${at}`} cx={at === 'center' ? '50%' : '15%'} cy={at === 'center' ? '42%' : '100%'} rx={at === 'center' ? '75%' : '120%'} ry={at === 'center' ? '55%' : '95%'} fx={at === 'center' ? '50%' : '15%'} fy={at === 'center' ? '42%' : '100%'}>
          <Stop offset="0" stopColor={pal.artGlow} stopOpacity="1" />
          <Stop offset="1" stopColor={pal.art} stopOpacity="1" />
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
  { h: 'noor', text: 'Copper runs short', g: '+14.1%', ids: ['copper', 'vst'] },
  { h: 'jess', text: 'Stablecoins replace cards', g: '+7.5%', ids: ['eth', 'coin'] },
];

function StreamCard({ c, w }: { c: (typeof STREAM)[number]; w: number }) {
  return (
    <View style={[s.card, { width: w }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Avatar name={c.h} size={20} />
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
  const [, theme] = useThemeMode();
  const art = PALETTES[theme].art;
  const colW = (w - 36) / 2 - 4;
  const cardH = 134; // card + gap, close enough for a seamless loop
  // Two columns, four different calls each: nothing on screen twice.
  const half = STREAM.length / 2;
  const loopH = half * cardH;
  const t = useLoop(!still, 40000);
  const up = t.interpolate({ inputRange: [0, 1], outputRange: [0, -loopH] });
  const down = t.interpolate({ inputRange: [0, 1], outputRange: [-loopH, 0] });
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
          {col(STREAM.slice(0, half), up, 0)}
          {col(STREAM.slice(half), down, 60)}
        </View>
      </View>
      {/* Fade the stream into the panel at the top and bottom. */}
      <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={art} stopOpacity="1" />
            <Stop offset="0.3" stopColor={art} stopOpacity="0" />
            <Stop offset="0.62" stopColor={art} stopOpacity="0" />
            <Stop offset="1" stopColor={art} stopOpacity="1" />
          </LinearGradient>
          {/* And at the sides, so cards cut by the panel edge fade out instead of stopping mid-word. */}
          <LinearGradient id="sides" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={art} stopOpacity="0.9" />
            <Stop offset="0.12" stopColor={art} stopOpacity="0" />
            <Stop offset="0.88" stopColor={art} stopOpacity="0" />
            <Stop offset="1" stopColor={art} stopOpacity="0.9" />
          </LinearGradient>
          <RadialGradient id="spot" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={art} stopOpacity="0.95" />
            <Stop offset="1" stopColor={art} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={w} height={h} fill="url(#fade)" />
        <Rect x="0" y="0" width={w} height={h} fill="url(#sides)" />
        <Rect x={w / 2 - 150} y={h * 0.5 - 150} width={300} height={300} fill="url(#spot)" />
      </Svg>
      <View style={[s.center, { top: h * 0.5 - 61 }]}>
        <MarkTile size={58} />
      </View>
    </>
  );
}

// ---------- 2 · Your call, typed ----------
const CALL = 'AI needs so much power that nuclear makes a comeback.';

function CallArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const quote = useEnter(active || still, still ? 0 : 120, 700);
  const picks = useEnter(active || still, still ? 0 : 900, 600);
  const rise = (v: Animated.Value, by = 10) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }] });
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
        <Animated.View style={rise(quote, 14)}>
          <Text style={[type.label, { color: colors.muted }]}>You call it</Text>
          <Text style={s.quote}>“{CALL}”</Text>
        </Animated.View>
        <Animated.View style={[{ marginTop: space.xl, gap: space.sm }, rise(picks)]}>
          <Text style={type.meta}>Foresia picks</Text>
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

// ---------- 3 · Your call, built into a portfolio ----------
const HOLD: [string, string, string, number][] = [['ccj', 'Cameco', 'Uranium miner', 40], ['vst', 'Vistra', 'Nuclear power', 30], ['gold', 'Gold', 'Hedge', 18], ['spy', 'S&P 500', 'The wider market', 12]];

function PortfolioArt({ w, h, active, still }: { w: number; h: number; active: boolean; still: boolean }) {
  const run = active || still;
  const card = useEnter(run, still ? 0 : 80, 600);
  const bar = useEnter(run, still ? 0 : 520, 900);
  const r0 = useEnter(run, still ? 0 : 900, 450);
  const r1 = useEnter(run, still ? 0 : 1000, 450);
  const r2 = useEnter(run, still ? 0 : 1100, 450);
  const r3 = useEnter(run, still ? 0 : 1200, 450);
  const rows = [r0, r1, r2, r3];
  const tones = [colors.accent, '#3FB596', '#2F8572', '#1F5D50'];
  const cw = Math.min(w - 40, 316);
  const barW = cw - 36;
  const top = Math.max(24, h / 2 - 178);
  const rise = (v: Animated.Value, by = 8) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }] });
  return (
    <>
      <Glow w={w} h={h} at="center" />
      <Animated.View style={[s.called, { width: cw, left: (w - cw) / 2, top }, rise(card, 16)]}>
        <Text style={type.meta}>Your call</Text>
        <Text style={[s.pfCall]} numberOfLines={2}>Nuclear makes a comeback</Text>
        {/* The bar is revealed left to right: the window slides in while its content slides back. */}
        <View style={[s.bar, { width: barW }]}>
          <Animated.View style={{ flex: 1, transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-barW, 0] }) }], overflow: 'hidden' }}>
            <Animated.View style={{ flexDirection: 'row', width: barW, height: '100%', gap: 3, transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [barW, 0] }) }] }}>
              {HOLD.map(([id, , , wt], i) => <View key={id} style={{ flex: wt, backgroundColor: tones[i], borderRadius: 3 }} />)}
            </Animated.View>
          </Animated.View>
        </View>
        <View style={{ marginTop: space.sm }}>
          {HOLD.map(([id, name, why, wt], i) => (
            <Animated.View key={id} style={[s.pfRow, i > 0 && s.pfRowLine, rise(rows[i], 6)]}>
              <AssetLogo id={id} size={28} />
              <View style={{ flex: 1 }}>
                <Text style={s.pfName}>{name}</Text>
                <Text style={type.meta}>{why}</Text>
              </View>
              <View style={[s.pfDot, { backgroundColor: tones[i] }]} />
              <Text style={s.pfWt}>{wt}%</Text>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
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
  const card = useEnter(active || still, still ? 0 : 100, 650);
  const backers = useEnter(active || still, still ? 0 : 650, 500);
  const earned = useEnter(active || still, still ? 0 : 1050, 500);
  const cw = Math.min(w - 48, 300);
  const top = Math.max(24, h / 2 - 150);
  const rise = (v: Animated.Value) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] });
  return (
    <>
      <Glow w={w} h={h} at="center" />
      <Animated.View style={[s.called, { width: cw, left: (w - cw) / 2, top, opacity: card, transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={s.stamp}><Text style={s.stampText}>✓ Called it</Text></View>
          <Text style={type.meta}>Settled Dec 2026</Text>
        </View>
        <Text style={[type.h2, { marginTop: space.md }]}>Gold hits a record this year</Text>
        <Text style={s.final}>+18.2%</Text>
        <View style={s.sep} />
        <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, rise(backers)]}>
          <View style={{ flexDirection: 'row' }}>
            {PEOPLE.map((n, i) => (
              <View key={n} style={[s.av, { marginLeft: i ? -8 : 0 }]}><Avatar name={n} size={24} /></View>
            ))}
          </View>
          <Text style={[type.small, { flex: 1 }]}>1,284 backed you</Text>
        </Animated.View>
        <Animated.View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: space.md }, rise(earned)]}>
          <Text style={type.small}>You earned</Text>
          <Text style={s.earned}>$46.20</Text>
        </Animated.View>
      </Animated.View>
    </>
  );
}

type Art = (p: { w: number; h: number; active: boolean; still: boolean }) => ReactNode;
const SLIDES: { key: string; title: string; sub: string; Art: Art }[] = [
  { key: 'stream', title: 'The world is your market', sub: 'Invest in what you think happens next.', Art: StreamArt },
  { key: 'call', title: 'Call what comes next', sub: 'Type it the way you’d text a friend.', Art: CallArt },
  { key: 'portfolio', title: 'Your view, made real', sub: 'We turn it into stocks, crypto and gold you own.', Art: PortfolioArt },
  { key: 'agent', title: 'Never miss a move', sub: 'Your agent reads the news so you don’t have to.', Art: AgentArt },
  { key: 'called', title: 'Be right. Get backed.', sub: 'Get a cut when people back your call and it pays off.', Art: CalledArt },
]

export function WelcomeSlides() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  // Web: measure before first paint, so slides arrive with buttons, not after.
  const box = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const r = (box.current as unknown as HTMLElement | null)?.getBoundingClientRect?.();
    if (r && r.width > 0) setSize({ w: r.width, h: r.height });
  }, []);
  const [index, setIndex] = useState(0);
  const still = useReduceMotion();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!size.w) return;
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.round(x / size.w);
    if (i !== index && Math.abs(x - i * size.w) < 2) setIndex(i);
  };
  const go = (i: number) => ref.current?.scrollTo({ x: i * size.w, animated: true });
  const artW = size.w - 20;
  const artH = Math.max(300, size.h - 158);

  return (
    <View ref={box} style={{ flex: 1 }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} {...({ dataSet: { noselect: '1' } } as object)}>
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
  handle: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  cardText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, color: colors.ink },
  gainPill: { paddingHorizontal: 8, height: 22, borderRadius: 7, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  gainText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.gain, fontVariant: ['tabular-nums'] },
  quote: { fontFamily: fonts.bodyMedium, fontSize: 26, lineHeight: 33, letterSpacing: -0.6, color: colors.ink, marginTop: space.sm, minHeight: 132 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingLeft: 7, paddingRight: 12, borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge },
  pickText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  pfCall: { fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 25, letterSpacing: -0.3, color: colors.ink, marginTop: 2 },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', marginTop: space.lg, backgroundColor: colors.fill },
  pfRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
  pfRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  pfName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: colors.ink },
  pfDot: { width: 8, height: 8, borderRadius: 4 },
  pfWt: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'], minWidth: 36, textAlign: 'right' },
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
  av: { borderRadius: 14, borderWidth: 2, borderColor: colors.card, backgroundColor: colors.card },
  earned: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink, fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', paddingHorizontal: space.xl + 4 },
  dotHit: { height: 36, paddingHorizontal: 3, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.faint },
  dotOn: { width: 20, backgroundColor: colors.ink },
});
