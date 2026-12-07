import { Share, Platform, StyleSheet, Text, View, Pressable } from 'react-native';
import type { Take } from '@called-it/shared';
import { Avatar, Button, Card, Gain, Verdict } from './ui';
import { LineChart } from './LineChart';
import { Icon } from './Icon';
import { compact, gainPct, horizonLabel, shortDate, usd } from '@/lib/format';
import { colors, radius, space, type, oneLine } from '@/lib/theme';

export function LiveTakeCard({ take, onShare, onPress }: { take: Take; onShare: () => void; onPress?: () => void }) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Text style={[type.label, { color: colors.gain }]}>Live</Text>
        {take.autopilot.enabled && <Text style={type.label}>· Agent on</Text>}
        <View style={{ flex: 1 }} />
        <Text style={[type.small, s.num]}>Ends {shortDate(take.resolvesAt)}</Text>
      </View>
      <Text style={[type.h2, { lineHeight: 26 }]}>{take.text}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
        <Text style={[type.h1, s.num]}>{usd(take.valueUsd)}</Text>
        <Gain value={g} />
      </View>
      <LineChart data={take.history} height={110} color={g >= 0 ? colors.gain : colors.loss} />
      <Button label="Share" variant="secondary" icon="share" onPress={onShare} style={{ height: 48 }} />
    </Card>
  );
}

export function TrendingRow({ take, onCopy, onOpen }: { take: Take; onCopy: () => void; onOpen?: () => void }) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  return (
    <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined} accessibilityLabel={`@${take.authorHandle}: ${take.text}`} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Avatar name={take.authorHandle} size={28} />
        <Text style={[type.label, oneLine, { color: colors.ink, flexShrink: 0 }]} numberOfLines={1}>@{take.authorHandle}</Text>
        <Text style={[type.small, oneLine, { flexShrink: 1 }]} numberOfLines={1}>· {horizonLabel(take.portfolio.horizon)} · {take.portfolio.risk}</Text>
        <View style={{ flex: 1 }} />
        <Text style={[type.small, s.num, oneLine, { flexShrink: 0 }]} numberOfLines={1}>{compact(take.copies)} backing</Text>
      </View>
      <Text style={[type.h3, { fontSize: 17, lineHeight: 22 }]} numberOfLines={4}>{take.text}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 72 }}><LineChart data={take.history} height={28} fill={false} color={g >= 0 ? colors.gain : colors.loss} /></View>
        <Gain value={g} style={{ fontSize: 14 }} />
        <View style={{ flex: 1 }} />
        <Pressable onPress={onCopy} hitSlop={5} style={({ pressed }) => [s.copyBtn, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel={`Back @${take.authorHandle}'s call`}>
          <Icon name="copy" size={15} color={colors.white} />
          <Text style={s.copyText}>Back</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

export function ResolvedRow({ take, onOpen }: { take: Take; onOpen?: () => void }) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  const called = take.status === 'called';
  return (
    <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined} accessibilityLabel={`@${take.authorHandle}: ${take.text}. ${called ? 'Called it' : 'Missed'}, ${g >= 0 ? 'up' : 'down'} ${Math.abs(g).toFixed(1)}%`} style={({ pressed }) => [s.row, { flexDirection: 'row', alignItems: 'center', gap: space.md }, pressed && s.pressed]}>
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={[type.small, s.num, oneLine]} numberOfLines={1}>@{take.authorHandle} · {shortDate(take.resolvesAt)}</Text>
        <Text style={[type.h3, { fontSize: 15 }]} numberOfLines={3}>{take.text}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: space.xs }}>
        <Verdict called={called} />
        <Gain value={g} style={{ fontSize: 13, lineHeight: 18 }} />
      </View>
    </Pressable>
  );
}

export async function shareTake(take: Take, onFallback: (msg: string) => void) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  const message = `I'm calling it: "${take.text}" — ${g >= 0 ? 'up' : 'down'} ${Math.abs(g).toFixed(1)}% so far. Back my call on Foresia.`;
  if (Platform.OS !== 'web') {
    try {
      await Share.share({ message });
    } catch {
      onFallback('Couldn’t open sharing. Try again.');
    }
    return;
  }
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  if (nav?.share) {
    try {
      await nav.share({ text: message });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // User closed the share sheet.
    }
  }
  try {
    if (!nav?.clipboard) throw new Error('No clipboard');
    await nav.clipboard.writeText(message);
    onFallback('Copied your call. Paste it anywhere.');
  } catch {
    onFallback('Couldn’t copy. Your browser blocked it.');
  }
}

const s = StyleSheet.create({
  row: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.sm + 2 },
  pressed: { backgroundColor: colors.bg },
  num: { fontVariant: ['tabular-nums'] },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 14, height: 34 },
  copyText: { ...type.label, fontSize: 14, color: colors.white },
});
