import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ASSETS, type Asset, type Take } from '@called-it/shared';
import { Icon } from './Icon';
import { AssetLogo, LogoStack } from './AssetLogo';
import { LineChart } from './LineChart';
import { FOR_YOU, TOPICS, believePct, timeLeft } from '@/lib/topics';
import { makerRecord, recordLabel } from '@/lib/rewards';
import { takeTitle } from '@/lib/themes';
import { compact, gainPct, usd } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';

/**
 * Home feed pieces in a prediction-market layout: dense white cards,
 * square thumbnails, the odds as the hero number, soft Believe / Doubt buttons.
 */

const mk = {
  card: colors.card,
  line: colors.line,
  text: colors.ink,
  sub: colors.muted,
  hover: '#F1F2F5',
  blue: colors.accent,
  yesBg: colors.gainSoft,
  yes: colors.gain,
  noBg: colors.lossSoft,
  // Votes are opinions, not money: teal for believe, neutral for doubt.
  believe: colors.accent,
  believeBg: colors.accentSoft,
  doubt: colors.ink,
  doubtBg: colors.fill,
  no: colors.loss,
};

const pctColor = (_p: number) => mk.believe;
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;

/** The take's lead holding, as its real logo. */
export function Thumb({ take, size = 40 }: { take: Take; size?: number }) {
  return <AssetLogo id={take.portfolio.holdings[0].assetId} size={size} />;
}

/** Believe / Doubt chip: quiet tint in lists, solid on the featured take. */
function YesNo({ tone, label, onPress, solid }: { tone: 'yes' | 'no'; label: string; onPress: () => void; solid?: boolean }) {
  const fg = tone === 'yes' ? mk.believe : mk.doubt;
  const bg = solid ? fg : tone === 'yes' ? mk.believeBg : mk.doubtBg;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }} style={({ pressed }) => [s.yn, { backgroundColor: bg }, pressed && { transform: [{ scale: 0.96 }] }]}>
      <Text style={[s.ynText, { color: solid ? '#FFFFFF' : fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Half-ring odds gauge with the percent inside. */
export function Gauge({ pct, size = 56 }: { pct: number; size?: number }) {
  const r = size / 2 - 3;
  const cx = size / 2;
  const cy = size / 2;
  const a = Math.PI * (1 - pct / 100);
  const end = { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
  const color = pctColor(pct);
  return (
    <View style={{ width: size, alignItems: 'center' }}>
      <Svg width={size} height={size / 2 + 3}>
        <Path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} stroke={mk.line} strokeWidth={4} fill="none" strokeLinecap="round" />
        {pct > 0 && <Path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${end.x} ${end.y}`} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />}
      </Svg>
      <Text style={[s.gaugePct, { marginTop: -size * 0.26 }]}>{pct}%</Text>
      <Text style={s.gaugeLabel}>believe</Text>
    </View>
  );
}

function SoftButton({ label, tone, onPress, value }: { label: string; tone: 'yes' | 'no'; onPress: () => void; value?: string }) {
  const bg = tone === 'yes' ? mk.believeBg : mk.doubtBg;
  const fg = tone === 'yes' ? mk.believe : mk.doubt;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label} ${value}` : label} style={({ pressed }) => [s.soft, { backgroundColor: bg }, pressed && { opacity: 0.75 }]}>
      <Text style={[s.softText, { color: fg }]}>{label}</Text>
      {value ? <Text style={[s.softText, { color: fg, opacity: 0.8 }]}>{value}</Text> : null}
    </Pressable>
  );
}

const money = (n: number) => usd(n, { cents: false });

/**
 * Skin in the game: what the maker put in and what it's worth now. Shown on every
 * call so you can see they mean it (their own money, not just an opinion).
 */
export function Stake({ take }: { take: Take }) {
  const diff = take.valueUsd - take.investedUsd;
  const up = diff >= 0;
  return (
    <View style={s.stake} accessible accessibilityLabel={`@${take.authorHandle} put in ${money(take.investedUsd)}, now ${money(take.valueUsd)}, ${up ? 'up' : 'down'} ${money(Math.abs(diff))}`}>
      <View style={{ flex: 1 }}>
        <Text style={s.stakeLabel}>@{take.authorHandle} put in</Text>
        <Text style={s.stakeValue}>{money(take.investedUsd)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.stakeLabel}>Now</Text>
        <Text style={s.stakeValue}>{money(take.valueUsd)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={s.stakeLabel}>{up ? 'Up' : 'Down'}</Text>
        <Text style={[s.stakeValue, { color: up ? mk.yes : mk.no }]}>{up ? '+' : '−'}{money(Math.abs(diff))}</Text>
      </View>
    </View>
  );
}

/** The maker's newest update, as a one-line teaser in the feed. */
function LatestUpdate({ take }: { take: Take }) {
  const u = take.updates?.[take.updates.length - 1];
  if (!u) return null;
  const n = take.updates!.length;
  return (
    <Text style={s.update} numberOfLines={2}>
      <Text style={s.updateHead}>Update{n > 1 ? ` · ${n}` : ''} · {ago(u.at)}  </Text>
      {u.text}
    </Text>
  );
}

/** "3h", "2d": short age for updates. */
export function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${Math.max(1, m)}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

function Meta({ take, handle }: { take: Take; handle?: boolean }) {
  if (handle) {
    return (
      <View style={{ gap: 2 }}>
        <Text style={s.metaText} numberOfLines={1}>{take.copies.toLocaleString()} backing · {timeLeft(take.resolvesAt)}</Text>
        <Text style={s.metaText} numberOfLines={1}>
          <Text style={{ color: mk.text, fontFamily: fonts.bodySemi }}>@{take.authorHandle}</Text> · {recordLabel(makerRecord(take.authorHandle))}
        </Text>
      </View>
    );
  }
  return (
    <Text style={s.metaText} numberOfLines={1}>
      {take.copies.toLocaleString()} backing · {timeLeft(take.resolvesAt)}
    </Text>
  );
}

// Fade the tabs themselves out at the right edge (web), so a cut-off tab reads as "scroll for more"
// on any background. A colour overlay showed as a pale box over the teal backdrop.
const tabMask = (Platform.OS === 'web'
  ? { maskImage: 'linear-gradient(to right, #000 82%, transparent)', WebkitMaskImage: 'linear-gradient(to right, #000 82%, transparent)' }
  : {}) as ViewStyle;

/** Text tabs across the top, "Trending" first. */
export function MarketTabs({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const items = [{ key: FOR_YOU, label: 'Trending' }, ...TOPICS];
  const [spots, setSpots] = useState<Record<string, { x: number; w: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);

  // Slide one underline to the active tab (under 200ms) instead of jumping.
  useEffect(() => {
    const spot = spots[value];
    if (!spot) return;
    if (!placed.current) {
      x.setValue(spot.x);
      w.setValue(spot.w);
      placed.current = true;
      return;
    }
    Animated.parallel([
      Animated.timing(x, { toValue: spot.x, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(w, { toValue: spot.w, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();
  }, [value, spots, x, w]);

  return (
    <View style={s.tabsWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tabMask} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.lg }} accessibilityRole="tablist">
        {items.map((t) => {
          const on = t.key === value;
          return (
            <Pressable
              key={t.key}
              onPress={() => onChange(t.key)}
              onLayout={(e) => {
                const { x: lx, width } = e.nativeEvent.layout;
                setSpots((p) => (p[t.key]?.x === lx && p[t.key]?.w === width ? p : { ...p, [t.key]: { x: lx, w: width } }));
              }}
              accessibilityRole="tab"
              aria-selected={on}
              style={s.tab}
              hitSlop={6}
            >
              <Text style={[s.tabText, on && { color: mk.text, fontFamily: fonts.bodySemi }]}>{t.label}</Text>
            </Pressable>
          );
        })}
        <Animated.View pointerEvents="none" style={[s.tabLine, { left: x, width: w }]} />
      </ScrollView>
    </View>
  );
}

/** The top market: big odds, chart since called, Believe / Doubt. */
export function HeroMarket({ take, onOpen, onBelieve, onDoubt }: { take: Take; onOpen: () => void; onBelieve: () => void; onDoubt: () => void }) {
  const yes = believePct(take);
  const g = gainPct(take.investedUsd, take.valueUsd);
  return (
    <View style={[s.card, { gap: space.md }]}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open call: ${take.text}`} style={({ pressed }) => [{ gap: space.md }, pressed && { opacity: 0.8 }]}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <Thumb take={take} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.heroTitle} numberOfLines={2}>{takeTitle(take)}</Text>
          <Text style={s.metaText} numberOfLines={2}>{take.text}</Text>
        </View>
      </View>

      {/* The return is the headline; the vote is context. Two big percentages side by side read as one. */}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
        <Text style={[s.heroPct, { color: g >= 0 ? mk.yes : mk.no }]}>{signed(g)}</Text>
        <Text style={[s.heroPctLabel, { flexShrink: 0 }]} numberOfLines={1}>since called</Text>
      </View>

      <LineChart data={take.history} height={96} baseline color={g >= 0 ? mk.yes : mk.no} />
      </Pressable>

      <Stake take={take} />
      <LatestUpdate take={take} />
      <Meta take={take} handle />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <YesNo tone="yes" label="Believe" onPress={onBelieve} />
        <YesNo tone="no" label="Doubt" onPress={onDoubt} />
        <View style={{ flex: 1 }} />
        {/* The vote sits with the vote buttons, not next to the return. */}
        <Text style={[s.change, { color: mk.believe, alignSelf: 'center' }]}>{yes}% <Text style={s.metaText}>believe</Text></Text>
      </View>
    </View>
  );
}

/** Flat market row: logo, title, odds on the right, Believe / Doubt underneath. */
export function MarketCard({ take, onOpen, onBelieve, onDoubt, first }: { take: Take; onOpen: () => void; onBelieve: () => void; onDoubt: () => void; first?: boolean }) {
  const yes = believePct(take);
  return (
    <View style={[s.mrow, !first && s.rowLine]}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open call: ${take.text}`} style={({ pressed }) => [{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }, pressed && { opacity: 0.7 }]}>
        <Thumb take={take} size={34} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.title} numberOfLines={2}>{takeTitle(take)}</Text>
          <Meta take={take} />
          <Stake take={take} />
          <LatestUpdate take={take} />
        </View>
        <View style={{ alignItems: 'flex-end', minWidth: 56 }}>
          <Text style={s.rowPct}>{yes}%</Text>
          <Text style={s.gaugeLabel}>believe</Text>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: space.sm, paddingLeft: 34 + space.md }}>
        <YesNo tone="yes" label="Believe" onPress={onBelieve} />
        <YesNo tone="no" label="Doubt" onPress={onDoubt} />
      </View>
    </View>
  );
}

/** Your own live takes as compact position rows. */
export function PositionsList({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <View style={s.flat}>
      {takes.map((t, i) => {
        const g = gainPct(t.investedUsd, t.valueUsd);
        return (
          <Pressable key={t.id} onPress={() => onOpen(t)} accessibilityRole="button" style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { opacity: 0.7 }]}>
            <Thumb take={t} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.rowTitle} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={s.metaText}>{timeLeft(t.resolvesAt)}{t.autopilot.enabled ? ' · Autopilot on' : ''}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text style={s.rowValue}>{usd(t.valueUsd, { cents: true })}</Text>
              <Text style={[s.rowChange, { color: g >= 0 ? mk.yes : mk.no }]}>{signed(g)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const MOVER_IDS = ['sol', 'coin', 'ccj', 'btc', 'tsla', 'nvda', 'pm-fed-cut', 'gold', 'nvo'];

/** Ranked list of today's biggest movers. Tap one to start a take. */
export function MoversList({ onPick, limit = 5, assets }: { onPick: (a: Asset) => void; limit?: number; assets?: Asset[] | null }) {
  const live = assets?.filter((a) => typeof a.change24h === 'number' && Number.isFinite(a.change24h));
  const pool = live?.length ? live : MOVER_IDS.map((id) => ASSETS.find((a) => a.id === id)).filter((a): a is Asset => !!a);
  const movers = [...pool].sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, limit);
  return (
    <View style={s.flat}>
      {movers.map((a, i) => {
        const up = a.change24h >= 0;
        return (
          <Pressable key={a.id} onPress={() => onPick(a)} accessibilityRole="button" accessibilityLabel={`${a.name}, ${up ? 'up' : 'down'} ${Math.abs(a.change24h)}% today. Make a call`} style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { opacity: 0.7 }]}>
            <Text style={s.rank}>{i + 1}</Text>
            <AssetLogo id={a.id} size={30} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={s.rowTitle} numberOfLines={1}>{a.name}</Text>
              <Text style={s.metaText}>{a.class === 'Prediction' ? `${Math.round(a.price * 100)}% chance` : a.class}</Text>
            </View>
            <View style={[s.pill, { backgroundColor: up ? mk.yesBg : mk.noBg }]}>
              <Icon name={up ? 'chart-up' : 'trend-down'} size={12} color={up ? mk.yes : mk.no} />
              <Text style={[s.rowChange, { color: up ? mk.yes : mk.no }]}>{Math.abs(a.change24h).toFixed(1)}%</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Takes that hit their date, with the outcome. */
export function ResolvedList({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <View style={s.flat}>
      {takes.map((t, i) => {
        const called = t.status === 'called';
        const g = gainPct(t.investedUsd, t.valueUsd);
        return (
          <Pressable key={t.id} onPress={() => onOpen(t)} accessibilityRole="button" style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { opacity: 0.7 }]}>
            <Thumb take={t} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.rowTitle} numberOfLines={2}>{takeTitle(t)}</Text>
              <Text style={s.metaText}>@{t.authorHandle}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <View style={[s.pill, { backgroundColor: called ? mk.yesBg : mk.noBg }]}>
                <Icon name={called ? 'check' : 'x'} size={11} color={called ? mk.yes : mk.no} strokeWidth={2.6} />
                <Text style={[s.pillText, { color: called ? mk.yes : mk.no }]}>{called ? 'Called it' : 'Missed'}</Text>
              </View>
              <Text style={[s.rowChange, { color: g >= 0 ? mk.yes : mk.no }]}>{signed(g)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Section header: bold title, optional link on the right. */
export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.sectionHead}>
      <Text style={s.sectionTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={s.sectionAction}>{action}</Text>
          <Icon name="chevron-right" size={14} color={mk.blue} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  stake: { flexDirection: 'row', gap: space.md, backgroundColor: mk.hover, borderRadius: 10, paddingHorizontal: space.md, paddingVertical: 8, marginTop: 6 },
  stakeLabel: { fontFamily: fonts.body, fontSize: 11, color: mk.sub },
  stakeValue: { fontFamily: fonts.bodySemi, fontSize: 14, color: mk.text, fontVariant: ['tabular-nums'] },
  update: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: mk.text, marginTop: 6 },
  updateHead: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
  card: { backgroundColor: mk.card, borderRadius: 12, borderWidth: 1, borderColor: mk.line, padding: 14, gap: 12, boxShadow: '0 1px 2px rgba(16,24,40,0.04)' },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: mk.line },
  mrow: { gap: 10, paddingVertical: 14 },
  rowPct: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 26, color: mk.text, fontVariant: ['tabular-nums'] },
  yn: { height: 30, paddingHorizontal: 14, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  ynText: { fontFamily: fonts.bodySemi, fontSize: 13, color: '#FFFFFF' },
  title: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, fontWeight: '600', color: mk.text, letterSpacing: -0.1 },
  heroTitle: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, color: mk.text, letterSpacing: -0.4 },
  heroPct: { fontFamily: fonts.bodyBold, color: mk.text, fontSize: 34, lineHeight: 38, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  heroPctLabel: { fontFamily: fonts.bodySemi, fontSize: 15, fontWeight: '600', color: mk.sub },
  change: { fontFamily: fonts.bodyBold, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  gaugePct: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 18, fontWeight: '700', color: mk.text, fontVariant: ['tabular-nums'] },
  gaugeLabel: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 14, color: mk.sub, fontWeight: '500' },
  soft: { flex: 1, height: 40, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  softText: { fontFamily: fonts.bodyBold, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: mk.sub, fontWeight: '500', fontVariant: ['tabular-nums'] },
  metaDot: { fontSize: 12, color: mk.sub },
  tabsWrap: { marginHorizontal: -space.xl, borderBottomWidth: 1, borderBottomColor: mk.line },
  tab: { alignItems: 'center', paddingTop: 2, paddingBottom: 10 },
  tabText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: mk.sub },
  tabLine: { position: 'absolute', bottom: 0, height: 2, borderRadius: 1, backgroundColor: mk.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11 },
  rowLine: { borderTopWidth: 1, borderTopColor: mk.line },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, fontWeight: '600', color: mk.text },
  rowValue: { fontFamily: fonts.bodyBold, fontSize: 15, fontWeight: '700', color: mk.text, fontVariant: ['tabular-nums'] },
  rowChange: { fontFamily: fonts.bodyBold, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rank: { width: 14, fontFamily: fonts.bodyBold, fontSize: 13, fontWeight: '700', color: mk.sub, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 12, fontWeight: '700' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 23, fontWeight: '700', color: mk.text, letterSpacing: -0.3 },
  sectionAction: { fontFamily: fonts.bodySemi, fontSize: 13, fontWeight: '600', color: mk.blue },
});

export const marketColors = mk;

/** Soft yes/no button, shared with other screens. */
export { SoftButton };
