import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { assetById, type Take } from '@called-it/shared';
import { useStore } from '@/state/store';
import { checkTakeNow } from '@/lib/api';
import { colors, fonts, space, type } from '@/lib/theme';
import { FadeIn } from './ui';

const STATUS: Record<NonNullable<Take['check']>['status'], { label: string; fg: string; bg: string }> = {
  on_track: { label: 'On track', fg: colors.gain, bg: colors.gainSoft },
  watching: { label: 'Watching closely', fg: colors.warn, bg: colors.warnSoft },
  at_risk: { label: 'At risk', fg: colors.loss, bg: colors.lossSoft },
};

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

/**
 * "Is it playing out?": the latest news check (status, summary, findings) with
 * a Check now button. Before the first check, today's price moves stand in.
 */
export function CheckPanel({ take }: { take: Take }) {
  const { setTakeCheck } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = take.check;
  const st = STATUS[c?.status ?? 'watching'];

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setTakeCheck(take.id, await checkTakeNow(take));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fallback = take.portfolio.holdings.slice(0, 3).map((h) => assetById(h.assetId)).filter((a): a is NonNullable<typeof a> => Boolean(a));

  return (
    <View>
      <Text style={[type.section, { marginBottom: space.sm }]}>Is it playing out?</Text>
      <View style={s.head}>
        <View style={[s.pill, { backgroundColor: st.bg }]}>
          <View style={[s.dot, { backgroundColor: st.fg }]} />
          <Text style={[s.pillText, { color: st.fg }]}>{c ? st.label : 'Not checked yet'}</Text>
        </View>
        <Text style={[type.small, { flex: 1 }]}>{c ? `Checked ${ago(c.at)}` : null}</Text>
        <Pressable onPress={run} disabled={busy} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [s.btn, pressed && { transform: [{ scale: 0.96 }] }]}>
          {busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Text style={s.btnText}>Check now</Text>}
        </Pressable>
      </View>
      {busy ? <Text style={[type.small, { marginTop: 6 }]}>Reading the latest news and prices…</Text> : null}
      {error ? <Text role="alert" style={[type.small, { color: colors.loss, marginTop: 6 }]}>{error}</Text> : null}

      {c ? (
        <FadeIn key={c.at}>
          <Text style={[type.body, { marginTop: space.sm }]}>{c.summary}</Text>
          {c.signals.map((sig, i) => (
            <View key={i} style={[s.signal, { borderTopWidth: 1, borderTopColor: colors.line }]}>
              <Text style={[s.mark, { color: sig.good ? colors.gain : colors.loss }]}>{sig.good ? '✓' : '!'}</Text>
              <Text style={[type.body, { flex: 1 }]}>{sig.text}</Text>
            </View>
          ))}
        </FadeIn>
      ) : (
        fallback.map((a, i) => {
          const up = a.change24h >= 0;
          return (
            <View key={a.id} style={[s.signal, i === 0 ? { marginTop: space.xs } : { borderTopWidth: 1, borderTopColor: colors.line }]}>
              <Text style={[s.mark, { color: up ? colors.gain : colors.loss }]}>{up ? '✓' : '!'}</Text>
              <Text style={[type.body, { flex: 1 }]}>{a.name} {up ? 'up' : 'down'} {Math.abs(a.change24h).toFixed(1)}% today</Text>
            </View>
          );
        })
      )}
      <View style={[s.signal, { borderTopWidth: 1, borderTopColor: colors.line }]}>
        <Text style={[s.mark, { color: colors.muted }]}>?</Text>
        <Text style={[type.body, { flex: 1, color: colors.muted }]}>Watching for: {take.portfolio.falsifier}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 26, borderRadius: 13 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: fonts.bodySemi, fontSize: 12 },
  btn: { height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', minWidth: 92 },
  btnText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  signal: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 11 },
  mark: { width: 14, fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 21, textAlign: 'center' },
});
