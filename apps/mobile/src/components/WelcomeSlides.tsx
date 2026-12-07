import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type TextStyle } from 'react-native';
import { Icon } from './Icon';
import { AssetLogo } from './AssetLogo';
import { BrandMark } from './Brand';
import { colors, fonts, space } from '@/lib/theme';

/**
 * The welcome screen's swipeable intro, on the dark grain background.
 * Slide 1 is the brand; 2–5 show the product in one picture each (the agent one runs live).
 * The user swipes (or taps a dot); nothing auto-advances.
 */
const INK = colors.white;
const SUB = 'rgba(255,255,255,0.72)';
const FAINT = 'rgba(255,255,255,0.56)';
const UP = '#5CD08B';
// Web only: balanced lines for the slogan titles so a two-line title never leaves one word alone.
const balance: TextStyle = Platform.OS === 'web' ? ({ textWrap: 'balance' } as TextStyle) : {};

const s = StyleSheet.create({
  slide: { flex: 1, paddingHorizontal: space.xl },
  // Visual sits in the background glow; title anchors just above the buttons.
  visual: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { gap: 6, paddingBottom: space.sm, minHeight: 76, justifyContent: 'flex-end' },
  title: { fontFamily: fonts.headingSemi, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: INK, textAlign: 'center' },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: SUB, textAlign: 'center' },
  name: { fontFamily: fonts.brand, fontSize: 24, letterSpacing: -0.8, color: INK },
  glass: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: space.lg,
  },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999 },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 13, color: FAINT, fontVariant: ['tabular-nums'] },
  prompt: { fontFamily: fonts.bodyMedium, fontSize: 14, color: FAINT },
  typed: { fontFamily: fonts.headingSemi, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: INK },
  caret: { fontFamily: fonts.body, color: colors.brandBright, fontSize: 26 },
  step: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  stepNext: { backgroundColor: colors.brandBright, borderColor: colors.brandBright },
  stepText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: SUB, fontVariant: ['tabular-nums'] },
  workDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brandBright },
  big: { fontFamily: fonts.headingSemi, fontSize: 52, lineHeight: 58, letterSpacing: -1.2, color: UP, fontVariant: ['tabular-nums'] },
  // Each dot's button is 44pt tall; the side padding sets the visible 8pt gap.
  dots: { flexDirection: 'row', justifyContent: 'center' },
  dotHit: { height: 44, paddingHorizontal: 4, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' },
  dotOn: { width: 18, backgroundColor: INK },
});

type Slide = { key: string; title: string; sub?: string; visual: ReactNode | ((active: boolean) => ReactNode); label: string };

const STORIES = 14;
// When each step finishes, in ms after the slide comes into view.
const T = { read: 1500, check: 2600, suggest: 3500 } as const;

/** Soft pulse for a step that's in progress. */
function usePulse(run: boolean) {
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!run) { o.setValue(1); return; }
    const native = Platform.OS !== 'web';
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0.35, duration: 600, useNativeDriver: native }),
      Animated.timing(o, { toValue: 1, duration: 600, useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [run, o]);
  return o;
}

function Step({ state, done, working, highlight }: { state: 'wait' | 'work' | 'done'; done: string; working: string; highlight?: boolean }) {
  const pulse = usePulse(state === 'work');
  if (state === 'wait') return <View style={{ height: 26 }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      {state === 'work' ? (
        <View style={s.step}>
          <Animated.View style={[s.workDot, { opacity: pulse }]} />
        </View>
      ) : (
        <View style={[s.step, highlight && s.stepNext]}>
          <Icon name={highlight ? 'bolt' : 'check'} size={13} color={highlight ? colors.ink : INK} />
        </View>
      )}
      <Text style={[s.stepText, (highlight && state === 'done') && { color: INK }]}>{state === 'done' ? done : working}</Text>
    </View>
  );
}

/**
 * Milliseconds since the slide came into view, capped at `total`. Resets when the slide
 * leaves, so each visit replays; jumps straight to `total` under Reduce Motion.
 */
function useElapsed(active: boolean, total: number, tick = 40) {
  const [t, setT] = useState(0);
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then(setStill).catch(() => {});
  }, []);
  useEffect(() => {
    if (!active) { setT(0); return; }
    if (still) { setT(total); return; }
    const start = Date.now();
    const id = setInterval(() => {
      const now = Math.min(total, Date.now() - start);
      setT(now);
      if (now >= total) clearInterval(id);
    }, tick);
    return () => clearInterval(id);
  }, [active, still, total, tick]);
  return t;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - (1 - x) ** 3;
/** Slight overshoot for things popping in. */
const easeOutBack = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;

/** The agent at work: reads, checks, then suggests. Replays each time the slide is shown. */
function AgentLive({ active }: { active: boolean }) {
  const t = useElapsed(active, T.suggest, 80);

  const read = Math.min(STORIES, Math.floor((t / T.read) * STORIES));
  const stepState = (doneAt: number, startAt: number) => (t >= doneAt ? 'done' : t >= startAt ? 'work' : 'wait') as 'wait' | 'work' | 'done';

  return (
    <View style={{ alignSelf: 'stretch', gap: 14, paddingHorizontal: space.md }}>
      <Step state={stepState(T.read, 0)} working={`Reading the news… ${read}`} done={`Read ${STORIES} news stories today`} />
      <Step state={stepState(T.check, T.read)} working="Checking your call…" done="Your call is on track" />
      <Step state={stepState(T.suggest, T.check)} working="Thinking…" done="Suggests: trim Apple, add gold" highlight />
    </View>
  );
}

/** Blinking text cursor; holds still when Reduce Motion is on. */
function Caret() {
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const native = Platform.OS !== 'web';
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0, duration: 1, delay: 530, useNativeDriver: native }),
      Animated.timing(o, { toValue: 1, duration: 1, delay: 530, useNativeDriver: native }),
    ]));
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => { if (!r) loop.start(); }).catch(() => loop.start());
    return () => loop.stop();
  }, [o]);
  return <Animated.Text style={[s.caret, { opacity: o }]}>|</Animated.Text>;
}

const CALL = 'Chip makers beat the market this half';

/** The call types itself out, then the cursor keeps blinking. */
function TypedCall({ active }: { active: boolean }) {
  const t = useElapsed(active, 1700);
  const shown = CALL.slice(0, Math.round((t / 1700) * CALL.length));
  return (
    <View style={{ alignSelf: 'stretch', gap: space.sm }}>
      <Text style={s.prompt}>What do you think will happen?</Text>
      {/* Full text reserves the height so the layout doesn't jump while typing. */}
      <View>
        <Text style={[s.typed, { opacity: 0 }]} aria-hidden>{CALL}|</Text>
        <Text style={[s.typed, StyleSheet.absoluteFill]}>
          {shown}<Caret />
        </Text>
      </View>
    </View>
  );
}

/** Logos pop in one by one; weights count up. */
function BasketLive({ active }: { active: boolean }) {
  const total = 1400;
  const t = useElapsed(active, total);
  return (
    <View style={[s.glass, { flexDirection: 'row', gap: space.lg, paddingHorizontal: space.xl }]}>
      {BASKET.map((b, i) => {
        const p = clamp01((t - i * 180) / 420);
        return (
          <View key={b.id} style={{ alignItems: 'center', gap: 6, opacity: p, transform: [{ scale: 0.6 + 0.4 * easeOutBack(p) }] }}>
            <AssetLogo id={b.id} size={44} ring="rgba(255,255,255,0.18)" />
            <Text style={s.meta}>{Math.round(b.w * easeOut(clamp01((t - i * 180) / 900)))}%</Text>
          </View>
        );
      })}
    </View>
  );
}

/** The return and the backers count up. */
function BackedLive({ active }: { active: boolean }) {
  const t = useElapsed(active, 1600);
  const p = easeOut(t / 1600);
  return (
    <View style={{ alignItems: 'center', gap: space.sm }}>
      <Text style={s.big}>+{(34.1 * p).toFixed(1)}%</Text>
      <View style={[s.glass, s.chip]}>
        <Text style={[s.meta, { color: INK }]}>{Math.round(1284 * p).toLocaleString('en-US')} backing</Text>
      </View>
    </View>
  );
}

// Holdings with real brand marks (MSFT/TSM only have letter fallbacks), still stocks, crypto and gold.
const BASKET = [
  { id: 'nvda', w: 35 },
  { id: 'aapl', w: 25 },
  { id: 'btc', w: 25 },
  { id: 'gold', w: 15 },
];

const SLIDES: Slide[] = [
  {
    key: 'brand',
    label: 'Foresia. The World is Your Market',
    title: 'The World is Your Market',
    visual: (
      <View style={{ alignItems: 'center', gap: space.md }}>
        <BrandMark size={76} color={INK} />
        <Text style={s.name}>Foresia</Text>
      </View>
    ),
  },
  {
    key: 'call',
    label: 'Call What Comes Next. Write what you think will happen.',
    title: 'Call What Comes Next',
    visual: (active) => <TypedCall active={active} />,
  },
  {
    key: 'basket',
    label: 'Your View, Made Real. A basket of real stocks, crypto and gold, picked to match.',
    title: 'Your View, Made Real',
    visual: (active) => <BasketLive active={active} />,
  },
  {
    key: 'agent',
    label: 'Never Miss a Move. An agent reads the news, checks your call and suggests changes you approve.',
    title: 'Never Miss a Move',
    visual: (active) => <AgentLive active={active} />,
  },
  {
    key: 'backed',
    label: 'Be Right. Get Followed. When others back your call, you earn a share.',
    title: 'Be Right. Get Followed.',
    visual: (active) => <BackedLive active={active} />,
  },
];

export function WelcomeSlides() {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };
  const go = (i: number) => ref.current?.scrollTo({ x: i * width, animated: true });

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {width > 0 &&
          SLIDES.map((sl, i) => (
            <View key={sl.key} style={[s.slide, { width }]} accessible accessibilityLabel={sl.label} accessibilityRole={i === 0 ? 'header' : undefined}>
              <View style={s.visual}>
                {typeof sl.visual === 'function' ? sl.visual(i === index) : sl.visual}
              </View>
              <View style={s.text}>
                <Text style={[s.title, balance]}>{sl.title}</Text>
                {sl.sub ? <Text style={s.sub}>{sl.sub}</Text> : null}
              </View>
            </View>
          ))}
      </ScrollView>

      <View style={s.dots}>
        {SLIDES.map((sl, i) => (
          <Pressable
            key={sl.key}
            onPress={() => go(i)}
            style={s.dotHit}
            accessibilityRole="button"
            accessibilityLabel={`Slide ${i + 1} of ${SLIDES.length}`}
            accessibilityState={{ selected: i === index }}
            aria-selected={i === index}
          >
            <View style={[s.dot, i === index && s.dotOn]} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
