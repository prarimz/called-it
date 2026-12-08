import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { Take, TakeUpdate } from '@called-it/shared';
import { glassStyle } from './Glass';
import { ago } from './Markets';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space, oneLine } from '@/lib/theme';

/**
 * A call's chart, drawn on a time axis:
 * - the value from the day it was called to today,
 * - a dashed "still to come" zone out to the end date (how far into the call you are),
 * - the maker's updates as dots on the line (tap one to read it),
 * - the S&P 500 over the same time, dashed, when we have it,
 * - drag to read any day.
 */

const RANGES = ['1W', '1M', 'All'] as const;
type Range = (typeof RANGES)[number];
const RANGE_LABEL: Record<Range, string> = { '1W': 'Past week', '1M': 'Past month', All: 'Since called' };
const DOT_HIT = 44;
const H = 190;
const TOP = 30; // room for the Today / Ends labels
const BOTTOM = 20;
const DAY = 86_400_000;

const shortDay = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const monthYear = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;

export function CallChart({ take, marks = [], updates: updatesIn, maker }: { take: Take; /** Moments to mark with a quiet hollow dot (e.g. a double down). */ marks?: { at: string; label: string }[]; /** The maker's updates, when they live on another call (backing). */ updates?: TakeUpdate[]; maker?: string }) {
  const allUpdates = updatesIn ?? take.updates ?? [];
  const who = maker ?? take.authorHandle;
  const [width, setWidth] = useState(0);
  const [range, setRange] = useState<Range>('All');
  const [scrub, setScrub] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  const live = take.status === 'live';
  const start = new Date(take.createdAt).getTime();
  const end = new Date(take.resolvesAt).getTime();
  const now = live ? Date.now() : end;

  const m = useMemo(() => {
    const all = take.history.length > 1 ? take.history : [take.investedUsd, take.valueUsd];
    const n = all.length;
    const step = (now - start) / Math.max(1, n - 1);
    const pts = all.map((v, i) => ({ t: start + i * step, v }));
    const shown = range === '1W' ? pts.slice(-7) : range === '1M' ? pts.slice(-30) : pts;
    const t0 = shown[0].t;
    // "All" runs to the end date so the future shows; shorter ranges stop at today.
    const t1 = range === 'All' && live ? end : shown[shown.length - 1].t;
    const market = range === 'All' && take.marketPct !== undefined ? { from: all[0], to: all[0] * (1 + take.marketPct / 100) } : null;
    const vals = [...shown.map((p) => p.v), ...(market ? [market.from, market.to] : [])];
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo || hi * 0.05 || 1) * 0.12;
    return { shown, t0, t1, market, lo: lo - pad, hi: hi + pad };
  }, [take.history, take.investedUsd, take.valueUsd, take.marketPct, range, start, end, now, live]);

  // Time axis. When the future is long (a 1-year call that's 2 months in), the past keeps at
  // least 72% of the width and the future zone is compressed into the rest, so the line stays
  // readable; the "Ends" label still says how far away the end is.
  const lastT = m.shown[m.shown.length - 1].t;
  const futureLong = m.t1 > lastT;
  const split = futureLong ? Math.max(0.72, (lastT - m.t0) / Math.max(1, m.t1 - m.t0)) : 1;
  const x = (t: number) =>
    t <= lastT || !futureLong
      ? (width * split * (t - m.t0)) / Math.max(1, lastT - m.t0)
      : width * split + (width * (1 - split) * (t - lastT)) / Math.max(1, m.t1 - lastT);
  const tAt = (px: number) => m.t0 + (Math.min(px, width * split) / Math.max(1, width * split)) * (lastT - m.t0);
  const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - (v - m.lo) / (m.hi - m.lo));
  const first = m.shown[0];
  const last = m.shown[m.shown.length - 1];
  const g = gainPct(first.v, last.v);
  const lineColor = g >= 0 ? colors.gain : colors.loss;

  const linePath = m.shown.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${x(last.t).toFixed(1)},${H - BOTTOM} L${x(first.t).toFixed(1)},${H - BOTTOM} Z`;

  // The value on a given day (nearest point), for update dots and scrubbing.
  const at = (t: number) => {
    let best = m.shown[0];
    for (const p of m.shown) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    return best;
  };
  const updates = allUpdates
    .map((u, i) => ({ ...u, i, t: new Date(u.at).getTime() }))
    .filter((u) => u.t >= m.t0 - DAY && u.t <= last.t + DAY);

  const scrubTo = (e: GestureResponderEvent) => {
    if (!width) return;
    if (e.nativeEvent.locationX > width * split + 4) return setScrub(null); // the future: nothing to read
    const t = tAt(e.nativeEvent.locationX);
    setScrub(m.shown.indexOf(at(t)));
  };
  const sp = scrub !== null ? m.shown[scrub] : null;
  const pickedUpdate = picked !== null ? allUpdates[picked] : null;
  const markDots = marks.map((k) => ({ ...k, t: Date.parse(k.at) })).filter((k) => k.t >= m.t0 && k.t <= last.t + DAY);

  return (
    <View style={{ gap: space.sm }}>
      {/* Readout: the range's change, or the day you're touching. */}
      <View style={s.readout}>
        {sp ? (
          <Text style={[s.readText, oneLine]} numberOfLines={1}>
            {shortDay(sp.t)} · {usd(sp.v, { cents: false })} · <Text style={{ color: gainPct(first.v, sp.v) >= 0 ? colors.gain : colors.loss }}>{signed(gainPct(first.v, sp.v))}</Text>
          </Text>
        ) : (
          range === 'All' ? null : (
            <Text style={[s.readText, oneLine]} numberOfLines={1}>
              <Text style={{ color: lineColor }}>{signed(g)}</Text> past {range === '1W' ? 'week' : 'month'}
            </Text>
          )
        )}
      </View>

      <View
        style={{ height: H, marginHorizontal: -space.sm }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={scrubTo}
        onResponderMove={scrubTo}
        onResponderRelease={() => setScrub(null)}
        onResponderTerminate={() => setScrub(null)}
        accessible
        accessibilityLabel={`Chart: ${markDots.length ? `${markDots.map((k) => k.label).join(', ')}. ` : ''}${signed(g)} ${range === 'All' ? 'since called' : `over the past ${range === '1W' ? 'week' : 'month'}`}${live && range === 'All' ? `, ends ${monthYear(end)}` : ''}`}
      >
        {width > 0 && (
          <Svg width={width} height={H}>
            <Defs>
              <LinearGradient id="cc-area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={lineColor} stopOpacity="0.16" />
                <Stop offset="1" stopColor={lineColor} stopOpacity="0" />
              </LinearGradient>
            </Defs>

            {/* Still to come: today → end date. */}
            {range === 'All' && live && x(end) - x(last.t) > 8 && (
              <>
                <Rect x={x(last.t)} y={TOP - 6} width={x(end) - x(last.t)} height={H - BOTTOM - TOP + 6} fill={colors.accent} opacity={0.05} />
                <Line x1={x(last.t)} y1={TOP - 6} x2={x(last.t)} y2={H - BOTTOM} stroke={colors.faint} strokeWidth={1} strokeDasharray="3,4" />
                <SvgText x={x(last.t) - 6} y={TOP - 10} fontSize={11} fill={colors.muted} fontFamily={fonts.bodySemi} textAnchor="end">Today</SvgText>
                {/* A short future zone can't fit "Ends …" beside "Today": drop it to the date axis. */}
                <SvgText x={width - 4} y={x(end) - x(last.t) < 96 ? H - 4 : TOP - 10} fontSize={11} fill={colors.muted} fontFamily={fonts.bodySemi} textAnchor="end">Ends {monthYear(end)}</SvgText>
              </>
            )}

            {/* Starting value, as a quiet baseline. */}
            <Line x1={0} y1={y(first.v)} x2={x(last.t)} y2={y(first.v)} stroke={colors.line} strokeWidth={1} strokeDasharray="2,4" />

            {/* S&P 500 over the same time (start and today, joined). */}
            {m.market && (
              <>
                <Line x1={x(first.t)} y1={y(m.market.from)} x2={x(last.t)} y2={y(m.market.to)} stroke={colors.faint} strokeWidth={1.5} strokeDasharray="5,4" />
                <SvgText x={x(last.t) - 8} y={y(m.market.to) + (m.market.to > last.v ? -8 : 16)} fontSize={11} fill={colors.muted} fontFamily={fonts.bodySemi} textAnchor="end">
                  S&amp;P 500 {signed(take.marketPct!)}
                </SvgText>
              </>
            )}

            <Path d={areaPath} fill="url(#cc-area)" />
            <Path d={linePath} stroke={lineColor} strokeWidth={2.25} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={x(last.t)} cy={y(last.v)} r={4} fill={lineColor} />

            {/* Maker updates on the line. */}
            {updates.map((u) => {
              const p = at(u.t);
              const on = picked === u.i;
              return <Circle key={u.i} cx={x(p.t)} cy={y(p.v)} r={on ? 7 : 5.5} fill={colors.accent} stroke={colors.bg} strokeWidth={2} />;
            })}

            {/* Your own moments (double downs): hollow, so they read as different from updates. */}
            {markDots.map((k) => {
              const p = at(k.t);
              return <Circle key={k.at} cx={x(p.t)} cy={y(p.v)} r={4.5} fill={colors.bg} stroke={colors.ink} strokeWidth={1.75} />;
            })}

            {/* Scrub marker. */}
            {sp && (
              <>
                <Line x1={x(sp.t)} y1={TOP - 6} x2={x(sp.t)} y2={H - BOTTOM} stroke={colors.ink} strokeWidth={1} opacity={0.35} />
                <Circle cx={x(sp.t)} cy={y(sp.v)} r={5} fill={colors.white} stroke={lineColor} strokeWidth={2.5} />
              </>
            )}

            <SvgText x={2} y={H - 4} fontSize={11} fill={colors.faint} fontFamily={fonts.body}>{shortDay(m.t0)}</SvgText>
          </Svg>
        )}

        {/* Tap targets for the update dots (bigger than the dots themselves). */}
        {width > 0 &&
          updates.map((u) => {
            const p = at(u.t);
            return (
              <Pressable
                key={u.i}
                onPress={() => setPicked(picked === u.i ? null : u.i)}
                accessibilityRole="button"
                accessibilityLabel={`Update from @${who}, ${ago(u.at)} ago`}
                accessibilityState={{ expanded: picked === u.i }}
                style={{ position: 'absolute', left: x(p.t) - DOT_HIT / 2, top: y(p.v) - DOT_HIT / 2, width: DOT_HIT, height: DOT_HIT }}
              />
            );
          })}
      </View>

      {pickedUpdate ? (
        <View style={s.note}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => router.push(`/maker/${who}`)} accessibilityRole="button" accessibilityLabel={`@${who}'s profile`} hitSlop={6}>
              {({ pressed }) => <Text style={[s.noteHead, pressed && { opacity: 0.6 }]}>@{who}</Text>}
            </Pressable>
            <Text style={[s.noteHead, s.noteTime]}> · {ago(pickedUpdate.at)}</Text>
          </View>
          <Text style={s.noteText}>{pickedUpdate.text}</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={s.seg} accessibilityRole="tablist">
          {RANGES.map((r) => {
            const on = r === range;
            return (
              <Pressable
                key={r}
                onPress={() => { setRange(r); setScrub(null); }}
                accessibilityRole="tab"
                accessibilityLabel={RANGE_LABEL[r]}
                accessibilityState={{ selected: on }}
                aria-selected={on}
                hitSlop={{ top: 8, bottom: 8 }}
                style={({ pressed }) => [s.segItem, on ? s.segOn : pressed && s.segPressed]}
              >
                <Text style={[s.segText, on && { color: colors.ink, fontFamily: fonts.bodySemi }]}>{r}</Text>
              </Pressable>
            );
          })}
        </View>
        {updates.length > 0 && !pickedUpdate ? <Text style={[s.hint, oneLine]} numberOfLines={1}>Tap a dot to read</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // Holds one line even when empty, so the chart doesn't jump when a scrub starts.
  readout: { minHeight: 20, justifyContent: 'center' },
  readText: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] },
  seg: { flexDirection: 'row', gap: 20 },
  segItem: { height: 30, minWidth: 28, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  segOn: { borderBottomColor: colors.accent },
  segPressed: { opacity: 0.6 },
  segText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  hint: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, flexShrink: 1, marginLeft: space.md },
  note: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: space.md, gap: 2 },
  noteHead: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, color: colors.accent },
  noteTime: { fontFamily: fonts.body, color: colors.muted },
  noteText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
