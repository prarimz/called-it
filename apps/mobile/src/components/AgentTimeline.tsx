import { useEffect, useId, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { assetById, type Take } from '@called-it/shared';
import { Icon } from './Icon';
import { AssetLogo } from './AssetLogo';
import { BrandMark } from './Brand';
import { colors, fonts, space, oneLine } from '@/lib/theme';

/**
 * The agent's work as a run timeline: a strip from when you called it to now, then a
 * card with a big live clock and a rail of what it checked — real logos, one line each,
 * older steps fading out — ending on the current state.
 */
export interface LogLine {
  at: string;
  text: string;
}

const GREEN = colors.accent;
const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Top strip: called → (the agent's last move) → now. */
export function TimelineStrip({ take, log }: { take: Take; log: LogLine[] }) {
  const start = new Date(take.createdAt).getTime();
  const now = Date.now();
  const move = log.find((l) => /Moved it back|Asked you/.test(l.text));
  const markAt = move ? new Date(move.at).getTime() : null;
  const frac = markAt ? Math.min(0.85, Math.max(0.15, (markAt - start) / Math.max(1, now - start))) : null;
  const markLabel = move ? (/Moved/.test(move.text) ? 'Rebalanced' : 'Asked you') : null;
  if (frac === null) return null;
  return (
    <View style={s.card} accessible accessibilityLabel={`Called ${day(new Date(start))}${markLabel ? `, ${markLabel.toLowerCase()}` : ''}, watching now`}>
      <View style={s.strip}>
        <View style={s.stripLine} />
        {frac !== null && <View style={[s.stripMark, { left: `${frac * 100}%` }]} />}
        <View style={s.stripEnd} />
      </View>
      <View style={s.stripLabels}>
        <Text style={s.stripLabel}>{day(new Date(start))}</Text>
        {frac !== null ? <Text style={[s.stripLabel, s.stripMid]}>{markLabel}</Text> : null}
        <Text style={s.stripLabel}>Now</Text>
      </View>
    </View>
  );
}

/** 9:38:36, seconds in grey. Ticks every second. */
export function LiveClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const hm = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '');
  return (
    <Text style={s.clock} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {hm}
      <Text style={s.clockSec}>:{String(t.getSeconds()).padStart(2, '0')}</Text>
    </Text>
  );
}

type Step = { mark: ReactNode; source: string; detail: string };

const chip = (children: ReactNode) => <View style={s.chip}>{children}</View>;
const agentMark = () => chip(<BrandMark size={13} color={colors.brand} small />);

/** A log line as "Source · detail" with a real logo where there is one. */
function toStep(text: string, take: Take): Step {
  const logoFor = (name: string) => {
    const h = take.portfolio.holdings.find((x) => (assetById(x.assetId)?.name ?? x.assetId) === name);
    return h ? <AssetLogo id={h.assetId} size={24} /> : chip(<Icon name="chart-up" size={13} color={colors.ink} />);
  };
  const news = text.match(/^Read the news: ([^.]+)\.\s*(.*)$/);
  if (news) return { mark: chip(<Icon name="globe" size={13} color={colors.ink} />), source: 'News', detail: `${news[1]} · ${news[2]}` };
  const c = text.match(/^Checked \d+ holdings\. (.+?) is ([+−-][\d.]+) pts off your mix(?:; acts at \d+)?\.?\s*(.*)$/);
  if (c) {
    const [, name, off, rest] = c;
    if (/Moved it back/.test(rest)) return { mark: agentMark(), source: 'Agent', detail: 'rebalanced to your mix' };
    const asked = rest.match(/Asked you before moving (\d+)%/);
    if (asked) return { mark: agentMark(), source: 'Agent', detail: `asked you · move ${asked[1]}%` };
    const hold = rest.match(/Holding off: (.+?)\.?$/);
    if (hold) return { mark: agentMark(), source: 'Agent', detail: `held off · ${hold[1]}` };
    return { mark: logoFor(name), source: name, detail: `${off} pts drift` };
  }
  if (/^Waiting for your OK/.test(text)) return { mark: agentMark(), source: 'Agent', detail: 'waiting for your OK' };
  if (/^Prices were unavailable/.test(text)) return { mark: chip(<Icon name="chart-up" size={13} color={colors.ink} />), source: 'Prices', detail: 'unavailable · retrying' };
  if (/past your/.test(text)) return { mark: chip(<Icon name="flag" size={13} color={colors.ink} />), source: 'Exit rule', detail: text.replace(/\s*Sell is your call\.?$/, '').replace(/\.$/, '') };
  if (/^You said no/.test(text)) return { mark: agentMark(), source: 'Agent', detail: 'holding off until tomorrow' };
  return { mark: agentMark(), source: 'Agent', detail: text };
}

export interface CurrentStep {
  title: string;
  sub: string;
  /** Teal while watching, grey when off. */
  live: boolean;
}

/**
 * The rail: a gradient track (faint at the top, teal at the bottom), past steps fading
 * upward, and the current state as the hero row.
 */
export function StepRail({ take, log, current }: { take: Take; log: LogLine[]; current: CurrentStep }) {
  const past = log.slice(0, 4).reverse(); // log is newest first; oldest at the top
  // Unique per rail: two call pages can be mounted at once, and a shared id would
  // make one rail paint with the other's (hidden) gradient.
  const gradId = `rail${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={s.rail}>
      <View style={s.track} pointerEvents="none">
        <Svg width={RAIL_W} height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.ink} stopOpacity={0.02} />
              <Stop offset="0.55" stopColor={colors.ink} stopOpacity={0.11} />
              <Stop offset="1" stopColor={current.live ? GREEN : colors.lineStrong} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={RAIL_W} height="100%" rx={RAIL_W / 2} fill={`url(#${gradId})`} />
        </Svg>
      </View>

      {past.map((l, i) => {
        const st = toStep(l.text, take);
        return (
          <View key={l.at + i} style={s.step} accessible accessibilityLabel={`${st.source}: ${st.detail}`}>
            {st.mark}
            <Text style={s.stepText}>
              <Text style={s.stepSource}>{st.source}</Text>
              {'  ·  '}
              {st.detail}
            </Text>
          </View>
        );
      })}

      <View style={s.hero} accessible accessibilityLabel={`${current.title}. ${current.sub}`}>
        <View style={s.heroMark}><BrandMark size={18} color={colors.white} small /></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[s.heroTitle, oneLine]} numberOfLines={1}>{current.title}</Text>
          <Text style={[s.heroSub, oneLine]} numberOfLines={1}>{current.sub}</Text>
        </View>
      </View>
      {/* The rail's end: level with the hero row, centred on the track. */}
      <View style={[s.dot, { borderColor: current.live ? GREEN : colors.lineStrong }]} pointerEvents="none" />
    </View>
  );
}

/** The one card look for the agent area (strip, Agent card, Ask card). */
export const agentCard = { backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.line, paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.lg } as const;

const RAIL_W = 6;
const RAIL_X = 4;
const GUTTER = 30; // space left of the steps for the rail
const HERO_H = 68;

const s = StyleSheet.create({
  card: { ...agentCard, gap: space.md },
  strip: { height: 18, justifyContent: 'center' },
  stripLine: { height: 2, borderRadius: 1, backgroundColor: GREEN, marginRight: 9 },
  stripMark: { position: 'absolute', top: -10, bottom: -10, width: 0, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong },
  stripEnd: { position: 'absolute', right: 0, width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: colors.ink, backgroundColor: colors.card },
  stripLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  stripLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
  stripMid: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },

  clock: { fontFamily: fonts.bodySemi, fontSize: 26, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  clockSec: { color: colors.faint },

  rail: { position: 'relative', paddingLeft: GUTTER, gap: 6 },
  track: { position: 'absolute', left: RAIL_X, top: 0, bottom: HERO_H / 2, width: RAIL_W, borderRadius: RAIL_W / 2, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: 6 },
  chip: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill },
  stepText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.muted },
  stepSource: { fontFamily: fonts.bodyMedium, color: colors.ink },

  hero: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: HERO_H, marginTop: space.sm, marginLeft: -10, paddingHorizontal: space.lg, borderRadius: 18, backgroundColor: colors.fill },
  dot: { position: 'absolute', left: RAIL_X + RAIL_W / 2 - 9, bottom: HERO_H / 2 - 9, width: 18, height: 18, borderRadius: 9, borderWidth: 3.5, backgroundColor: colors.card },
  heroMark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  heroTitle: { fontFamily: fonts.bodySemi, fontSize: 17, letterSpacing: -0.2, color: colors.ink },
  heroSub: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
