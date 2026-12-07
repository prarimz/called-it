import { useMemo } from 'react';
import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { useAlerts } from '@/lib/alerts';
import { takeTitle } from '@/lib/themes';
import { usd } from '@/lib/format';
import { colors, fonts, space, type, oneLine, row } from '@/lib/theme';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SLOP = { top: 12, bottom: 12, left: 8, right: 8 };

const signedPct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;
const signedUsd = (n: number) => `${n >= 0 ? '+' : '−'}${usd(Math.abs(n), { cents: true })}`;

/** A call's value about a week ago: the history point ~7 back (one a day), or its first. */
function weekStart(t: Take): number {
  const h = t.history;
  // Made (or backed) this week: the week starts from what you put in, not from history before you owned it.
  const since = new Date(t.entry?.at ?? t.createdAt).getTime();
  if (h.length === 0 || Date.now() - since < 7 * 86_400_000) return t.investedUsd;
  return h[Math.max(0, h.length - 8)];
}

/** Home: the last seven days across your calls. Renders nothing without calls. */
export function WeeklyRecap({ takes }: { takes: Take[] }) {
  const alerts = useAlerts();

  const week = useMemo(() => {
    const rows = takes.map((t) => {
      const from = weekStart(t);
      return { t, from, change: t.valueUsd - from, pct: from > 0 ? (t.valueUsd / from - 1) * 100 : 0 };
    });
    const from = rows.reduce((s, r) => s + r.from, 0);
    const change = rows.reduce((s, r) => s + r.change, 0);
    const sorted = [...rows].sort((a, b) => b.pct - a.pct);
    return { change, pct: from > 0 ? (change / from) * 100 : 0, best: sorted[0], worst: sorted.length > 1 ? sorted[sorted.length - 1] : undefined };
  }, [takes]);

  const agentChanges = useMemo(() => {
    if (!alerts.real) return null;
    const mine = new Set(takes.map((t) => t.id));
    const since = Date.now() - WEEK_MS;
    return alerts.events.filter((e) => e.type === 'rebalance.executed' && mine.has(e.takeId) && Date.parse(e.at) >= since).length;
  }, [alerts.real, alerts.events, takes]);

  if (takes.length === 0 || !week.best) return null;

  const up = week.change >= 0;
  const share = () => {
    const text = `My week on Foresia: ${signedPct(week.pct)}. Best call: ${takeTitle(week.best!.t)} ${signedPct(week.best!.pct)}`;
    Linking.openURL(`https://x.com/intent/post?text=${encodeURIComponent(text)}`).catch(() => {});
  };

  return (
    <View>
      <View style={s.headRow}>
        <Text style={type.section} accessibilityRole="header">Your week</Text>
        <Pressable onPress={share} accessibilityRole="link" accessibilityLabel="Share your week on X" hitSlop={SLOP} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <Text style={s.link}>Share</Text>
        </Pressable>
      </View>
      <Text style={[s.total, { color: up ? colors.gain : colors.loss }]}>
        {signedUsd(week.change)} <Text style={s.totalPct}>({signedPct(week.pct)})</Text>
      </Text>
      <View style={[s.flat, { marginTop: space.sm }]}>
        <Line label="Best" r={week.best} />
        {week.worst ? <Line label="Worst" r={week.worst} divider /> : null}
      </View>
      {agentChanges !== null ? (
        <Text style={[type.small, s.num, { marginTop: space.sm }]}>
          {agentChanges === 0 ? 'No agent changes' : `Agent made ${agentChanges} ${agentChanges === 1 ? 'change' : 'changes'}`}
        </Text>
      ) : null}
    </View>
  );
}

function Line({ label, r, divider }: { label: string; r: { t: Take; pct: number }; divider?: boolean }) {
  const title = takeTitle(r.t);
  const pct = signedPct(r.pct);
  return (
    <Pressable
      onPress={() => router.push(`/take/${r.t.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${label} this week: ${title}, ${pct}`}
      style={({ pressed }) => [s.row, divider && s.divider, pressed && { opacity: 0.7 }]}
    >
      <Text style={s.label}>{label}</Text>
      <Text style={[s.title, oneLine]} numberOfLines={1}>{title}</Text>
      <Text style={[s.pct, { color: r.pct >= 0 ? colors.gain : colors.loss }]}>{pct}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  total: { fontFamily: fonts.bodyBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  totalPct: { fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: 0 },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.compact },
  label: { width: 44, fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  title: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  pct: { fontFamily: fonts.bodySemi, fontSize: 13, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
});
