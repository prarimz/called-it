import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ASSETS, type Asset, type Take } from '@called-it/shared';
import { Avatar, ClassTag, Gain, Verdict } from './ui';
import { LineChart } from './LineChart';
import { AssetLogo } from './AssetLogo';
import { walk } from '@/lib/mockData';
import { gainPct, shortDate } from '@/lib/format';
import { colors, radius, space, type, oneLine } from '@/lib/theme';

/** Horizontal strip that bleeds to the screen edges inside a padded Screen. */
function Strip({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.sm }}>
      {children}
    </ScrollView>
  );
}

const MOVER_IDS = ['sol', 'coin', 'ccj', 'btc', 'tsla', 'nvda', 'pm-fed-cut', 'gold', 'nvo'];

/** Biggest movers today, each a one-tap start for a take. */
export function MoversStrip({ onPick }: { onPick: (a: Asset) => void }) {
  const movers = MOVER_IDS.map((id) => ASSETS.find((a) => a.id === id)!).filter(Boolean).sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h));
  return (
    <Strip>
      {movers.map((a, idx) => {
        const up = a.change24h >= 0;
        return (
          <Pressable key={a.id} onPress={() => onPick(a)} style={({ pressed }) => [s.mover, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={`${a.name}, ${up ? 'up' : 'down'} ${Math.abs(a.change24h).toFixed(1)}% today`}>
            <View style={s.between}>
              <AssetLogo id={a.id} size={30} />
              <ClassTag cls={a.class} />
            </View>
            <Text style={[s.moverName, oneLine]} numberOfLines={1}>{a.name}</Text>
            <LineChart data={walk(idx * 17 + 5, 24, 100, a.change24h / 100 * 4, 0.012)} height={30} fill={false} color={up ? colors.gain : colors.loss} />
            <Gain value={a.change24h} style={{ fontSize: 14, lineHeight: 18 }} />
          </Pressable>
        );
      })}
    </Strip>
  );
}

/** Takes that just hit their date: the payoff moment, for social proof. */
export function ResolvedStrip({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <Strip>
      {takes.map((t) => {
        const called = t.status === 'called';
        const g = gainPct(t.investedUsd, t.valueUsd);
        return (
          <Pressable key={t.id} onPress={() => onOpen(t)} style={({ pressed }) => [s.resolved, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={`@${t.authorHandle}: ${t.text}. ${called ? 'Called it' : 'Missed'}, ${g >= 0 ? 'up' : 'down'} ${Math.abs(g).toFixed(1)}%`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Avatar name={t.authorHandle} size={24} />
              <Text style={[s.handle, oneLine]} numberOfLines={1}>@{t.authorHandle}</Text>
              <Verdict called={called} />
            </View>
            <Text style={s.resolvedTitle} numberOfLines={2}>{t.text}</Text>
            <View style={[s.between, { alignItems: 'baseline' }]}>
              <Gain value={g} style={{ fontSize: 18, lineHeight: 22 }} />
              <Text style={[type.small, s.num]}>{shortDate(t.resolvesAt)}</Text>
            </View>
          </Pressable>
        );
      })}
    </Strip>
  );
}

const s = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pressed: { backgroundColor: colors.bg },
  num: { fontVariant: ['tabular-nums'] },
  mover: { width: 132, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: space.sm },
  moverName: { ...type.h3, fontSize: 15 },
  resolved: { width: 248, minHeight: 44, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.sm },
  handle: { ...type.label, color: colors.ink, flex: 1 },
  resolvedTitle: { ...type.h3, fontSize: 15, lineHeight: 20, minHeight: 40 },
});
