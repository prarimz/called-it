import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ASSETS, type Asset, type Take } from '@called-it/shared';
import { Icon } from './Icon';
import { AssetLogo, LogoStack } from './AssetLogo';
import { LineChart } from './LineChart';
import { FOR_YOU, TOPICS, believePct, daysLeft, topicOf } from '@/lib/topics';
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
  no: colors.loss,
};

const pctColor = (p: number) => (p >= 50 ? mk.yes : mk.no);
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;

/** The take's lead holding, as its real logo. */
export function Thumb({ take, size = 40 }: { take: Take; size?: number }) {
  return <AssetLogo id={take.portfolio.holdings[0].assetId} size={size} />;
}

/** Compact solid Believe / Doubt chip. */
function YesNo({ tone, label, onPress }: { tone: 'yes' | 'no'; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={4} style={({ pressed }) => [s.yn, { backgroundColor: tone === 'yes' ? mk.yes : mk.no }, pressed && { opacity: 0.8 }]}>
      <Text style={s.ynText}>{label}</Text>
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
  const bg = tone === 'yes' ? mk.yesBg : mk.noBg;
  const fg = tone === 'yes' ? mk.yes : mk.no;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label} ${value}` : label} style={({ pressed }) => [s.soft, { backgroundColor: bg }, pressed && { opacity: 0.75 }]}>
      <Text style={[s.softText, { color: fg }]}>{label}</Text>
      {value ? <Text style={[s.softText, { color: fg, opacity: 0.8 }]}>{value}</Text> : null}
    </Pressable>
  );
}

function Meta({ take }: { take: Take }) {
  return (
    <Text style={s.metaText} numberOfLines={1}>
      {take.copies.toLocaleString()} backing · {daysLeft(take.resolvesAt)}d left · @{take.authorHandle}
    </Text>
  );
}

/** Text tabs across the top, "Trending" first. */
export function MarketTabs({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const items = [{ key: FOR_YOU, label: 'Trending' }, ...TOPICS];
  return (
    <View style={s.tabsWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.lg }}>
        {items.map((t) => {
          const on = t.key === value;
          return (
            <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" aria-selected={on} style={s.tab} hitSlop={6}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[s.tabText, on && { color: mk.text, fontFamily: fonts.bodySemi }]}>{t.label}</Text>
              </View>
              <View style={[s.tabLine, on && { backgroundColor: mk.text }]} />
            </Pressable>
          );
        })}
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
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open take: ${take.text}`} style={({ pressed }) => [{ gap: space.md }, pressed && { opacity: 0.8 }]}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <Thumb take={take} size={48} />
        <Text style={s.heroTitle} numberOfLines={3}>{take.text}</Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
        <Text style={s.heroPct}>{yes}%</Text>
        <Text style={s.heroPctLabel}>believe</Text>
        <View style={{ flex: 1 }} />
        <Text style={[s.change, { color: g >= 0 ? mk.yes : mk.no }]}>{signed(g)}</Text>
        <Text style={s.metaText}>since called</Text>
      </View>

      <LineChart data={take.history} height={96} fill={false} baseline color={g >= 0 ? mk.yes : mk.no} />
      </Pressable>

      <Meta take={take} />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <YesNo tone="yes" label="Believe" onPress={onBelieve} />
        <YesNo tone="no" label="Doubt" onPress={onDoubt} />
      </View>
    </View>
  );
}

/** Flat market row: logo, title, odds on the right, Believe / Doubt underneath. */
export function MarketCard({ take, onOpen, onBelieve, onDoubt, first }: { take: Take; onOpen: () => void; onBelieve: () => void; onDoubt: () => void; first?: boolean }) {
  const yes = believePct(take);
  return (
    <View style={[s.mrow, !first && s.rowLine]}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open take: ${take.text}`} style={({ pressed }) => [{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }, pressed && { opacity: 0.7 }]}>
        <Thumb take={take} size={34} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.title} numberOfLines={3}>{take.text}</Text>
          <Meta take={take} />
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
              <Text style={s.rowTitle} numberOfLines={1}>{t.text}</Text>
              <Text style={s.metaText}>{daysLeft(t.resolvesAt)}d left{t.autopilot.enabled ? ' · Autopilot on' : ''}</Text>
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
export function MoversList({ onPick, limit = 5 }: { onPick: (a: Asset) => void; limit?: number }) {
  const movers = MOVER_IDS.map((id) => ASSETS.find((a) => a.id === id)).filter((a): a is Asset => !!a).sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, limit);
  return (
    <View style={s.flat}>
      {movers.map((a, i) => {
        const up = a.change24h >= 0;
        return (
          <Pressable key={a.id} onPress={() => onPick(a)} accessibilityRole="button" accessibilityLabel={`${a.name}, ${up ? 'up' : 'down'} ${Math.abs(a.change24h)}% today. Make a take`} style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { opacity: 0.7 }]}>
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
              <Text style={s.rowTitle} numberOfLines={2}>{t.text}</Text>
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
  card: { backgroundColor: mk.card, borderRadius: 12, borderWidth: 1, borderColor: mk.line, padding: 14, gap: 12, boxShadow: '0 1px 2px rgba(16,24,40,0.04)' },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: mk.line },
  mrow: { gap: 10, paddingVertical: 14 },
  rowPct: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 26, color: mk.text, fontVariant: ['tabular-nums'] },
  yn: { height: 30, paddingHorizontal: 14, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  ynText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: '#FFFFFF' },
  title: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, fontWeight: '600', color: mk.text, letterSpacing: -0.1 },
  heroTitle: { flex: 1, fontSize: 18, lineHeight: 23, fontWeight: '700', color: mk.text, letterSpacing: -0.3 },
  heroPct: { fontFamily: fonts.bodyBold, color: mk.text, fontSize: 34, lineHeight: 38, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  heroPctLabel: { fontSize: 15, fontWeight: '600', color: mk.sub },
  change: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  gaugePct: { fontSize: 15, lineHeight: 18, fontWeight: '700', color: mk.text, fontVariant: ['tabular-nums'] },
  gaugeLabel: { fontSize: 10.5, lineHeight: 12, color: mk.sub, fontWeight: '500' },
  soft: { flex: 1, height: 40, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  softText: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, lineHeight: 16, color: mk.sub, fontWeight: '500', fontVariant: ['tabular-nums'] },
  metaDot: { fontSize: 12, color: mk.sub },
  tabsWrap: { marginHorizontal: -space.xl, borderBottomWidth: 1, borderBottomColor: mk.line },
  tab: { alignItems: 'center', gap: 8, paddingTop: 2 },
  tabText: { fontFamily: fonts.bodyMedium, fontSize: 14.5, color: mk.sub },
  tabLine: { height: 2, alignSelf: 'stretch', backgroundColor: 'transparent', marginBottom: -1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11 },
  rowLine: { borderTopWidth: 1, borderTopColor: mk.line },
  rowTitle: { fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: mk.text },
  rowValue: { fontSize: 14.5, fontWeight: '700', color: mk.text, fontVariant: ['tabular-nums'] },
  rowChange: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rank: { width: 14, fontSize: 13, fontWeight: '700', color: mk.sub, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  pillText: { fontSize: 11.5, fontWeight: '700' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: mk.text, letterSpacing: -0.3 },
  sectionAction: { fontSize: 13.5, fontWeight: '600', color: mk.blue },
});

export const marketColors = mk;

/** Soft yes/no button, shared with other screens. */
export { SoftButton };
