import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Icon, type IconName } from './Icon';
import { colors, fonts, radius, space } from '@/lib/theme';

/**
 * The agent's work, laid out like a run timeline: a strip from when you made the call
 * to now, a live clock, and a rail of what it checked, newest at the bottom with the
 * current state highlighted.
 */
export interface LogLine {
  at: string;
  text: string;
}

const LINE = colors.brandBright;

const hm = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '');
const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Top strip: called → (last move) → now. */
export function TimelineStrip({ take, log }: { take: Take; log: LogLine[] }) {
  const start = new Date(take.createdAt).getTime();
  const now = Date.now();
  const move = log.find((l) => /Moved it back|Asked you/.test(l.text));
  const markAt = move ? new Date(move.at).getTime() : null;
  const frac = markAt ? Math.min(0.92, Math.max(0.08, (markAt - start) / Math.max(1, now - start))) : null;
  return (
    <View style={s.card} accessible accessibilityLabel={`Called ${day(new Date(start))}${move ? `, ${/Moved/.test(move.text) ? 'rebalanced' : 'asked you'} ${day(new Date(markAt!))}` : ''}, watching now`}>
      <View style={s.track}>
        <View style={s.trackLine} />
        {frac !== null && <View style={[s.markLine, { left: `${frac * 100}%` }]} />}
        <View style={s.endDot} />
      </View>
      <View style={s.labels}>
        <Text style={s.label}>Called {day(new Date(start))}</Text>
        {frac !== null ? <Text style={[s.label, s.labelMid]}>{/Moved/.test(move!.text) ? 'Rebalanced' : 'Asked you'}</Text> : null}
        <Text style={s.label}>Now</Text>
      </View>
    </View>
  );
}

/** 9:38:36, seconds muted. Ticks every second. */
export function LiveClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const ss = String(t.getSeconds()).padStart(2, '0');
  return (
    <Text style={s.clock} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {hm(t)}
      <Text style={s.clockSec}>:{ss}</Text>
    </Text>
  );
}

type Step = { icon: IconName; source: string; detail: string };

/** Turns a plain log line into "Source · detail" with an icon. */
export function toStep(text: string): Step {
  const news = text.match(/^Read the news: ([^.]+)\.\s*(.*)$/);
  if (news) return { icon: 'globe', source: 'News', detail: `${news[1]} · ${news[2]}` };
  const checked = text.match(/^Checked \d+ holdings\. (.+?) is ([+−-][\d.]+) pts off your mix(?:; acts at \d+)?\.?\s*(.*)$/);
  if (checked) {
    const rest = checked[3];
    if (/Moved it back/.test(rest)) return { icon: 'bolt', source: 'Agent', detail: `Rebalanced · ${checked[1]} was ${checked[2]} pts off` };
    const asked = rest.match(/Asked you before moving (\d+)%/);
    if (asked) return { icon: 'check', source: 'Agent', detail: `Asked you · move ${asked[1]}%` };
    const hold = rest.match(/Holding off: (.+?)\.?$/);
    if (hold) return { icon: 'clock', source: 'Agent', detail: `Held off · ${hold[1]}` };
    return { icon: 'chart-up', source: 'Prices', detail: `${checked[1]} ${checked[2]} pts off your mix` };
  }
  if (/^Waiting for your OK/.test(text)) return { icon: 'check', source: 'Agent', detail: 'Waiting for your OK' };
  if (/^Prices were unavailable/.test(text)) return { icon: 'chart-up', source: 'Prices', detail: 'Unavailable · retrying' };
  if (/past your|Sell is your call/.test(text)) return { icon: 'flag', source: 'Exit rule', detail: text.replace(/\s*Sell is your call\.?$/, '') };
  if (/^You said no/.test(text)) return { icon: 'clock', source: 'Agent', detail: 'Holding off until tomorrow' };
  return { icon: 'bolt', source: 'Agent', detail: text };
}

/**
 * The rail: past steps (newest last, older ones fading), then the current state in a
 * soft card. The rail fills up to the current step.
 */
export function StepRail({ log, current }: { log: LogLine[]; current: { icon: IconName; title: string; sub: string } }) {
  const past = log.slice(0, 4).reverse(); // log is newest first
  return (
    <View style={s.rail}>
      <View style={s.railTrack} />
      <View style={[s.railFill, { top: past.length ? '35%' : '60%' }]} />
      {past.map((l, i) => {
        const st = toStep(l.text);
        const fade = 0.45 + (0.55 * (i + 1)) / (past.length + 1);
        return (
          <View key={l.at + i} style={[s.step, { opacity: fade }]} accessible accessibilityLabel={`${st.source}: ${st.detail}`}>
            <View style={s.stepIcon}><Icon name={st.icon} size={13} color={colors.ink} /></View>
            <Text style={s.stepText} numberOfLines={2}>
              <Text style={s.stepSource}>{st.source}</Text> · {st.detail}
            </Text>
          </View>
        );
      })}
      <View style={s.railDot} />
      <View style={s.current} accessible accessibilityLabel={`${current.title}. ${current.sub}`}>
        <View style={[s.stepIcon, s.currentIcon]}><Icon name={current.icon} size={14} color={colors.white} /></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.currentTitle} numberOfLines={1}>{current.title}</Text>
          <Text style={s.currentSub} numberOfLines={1}>{current.sub}</Text>
        </View>
      </View>
    </View>
  );
}

const RAIL_X = 6;
const CUR_H = 60;

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, gap: space.sm },
  track: { height: 16, justifyContent: 'center' },
  trackLine: { height: 3, borderRadius: 2, backgroundColor: LINE, marginRight: 8 },
  markLine: { position: 'absolute', top: -6, bottom: -6, width: 0, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong },
  endDot: { position: 'absolute', right: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.card },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  labelMid: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },

  clock: { fontFamily: fonts.bodySemi, fontSize: 20, color: colors.ink, fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  clockSec: { color: colors.faint },

  rail: { position: 'relative', paddingLeft: RAIL_X + 18, gap: space.sm },
  railTrack: { position: 'absolute', left: RAIL_X, top: 4, bottom: CUR_H / 2, width: 4, borderRadius: 2, backgroundColor: colors.fill },
  railFill: { position: 'absolute', left: RAIL_X, bottom: CUR_H / 2, width: 4, borderRadius: 2, backgroundColor: LINE },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  stepIcon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill },
  stepText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  stepSource: { fontFamily: fonts.bodySemi, color: colors.ink },
  current: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: CUR_H, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.bg },
  // Centred on the rail, level with the current step.
  railDot: { position: 'absolute', left: RAIL_X + 2 - 7, bottom: CUR_H / 2 - 7, width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: LINE, backgroundColor: colors.card, zIndex: 1 },
  currentIcon: { backgroundColor: colors.accent },
  currentTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  currentSub: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
});
