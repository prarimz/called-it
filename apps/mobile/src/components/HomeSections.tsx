import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ASSETS, type Asset, type Take } from '@called-it/shared';
import { Avatar, Badge, ClassTag, Gain } from './ui';
import { LineChart } from './LineChart';
import { AssetLogo } from './AssetLogo';
import { walk } from '@/lib/mockData';
import { gainPct, shortDate } from '@/lib/format';
import { colors, radius, space, type } from '@/lib/theme';

/** Horizontal strip that bleeds to the screen edges inside a padded Screen. */
function Strip({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.sm + 2 }}>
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
          <Pressable key={a.id} onPress={() => onPick(a)} style={({ pressed }) => [s.mover, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${a.name}, ${up ? 'up' : 'down'} ${Math.abs(a.change24h)}% today`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <AssetLogo id={a.id} size={30} />
              <ClassTag cls={a.class} />
            </View>
            <Text style={[type.h3, { fontSize: 15 }]} numberOfLines={1}>{a.name}</Text>
            <LineChart data={walk(idx * 17 + 5, 24, 100, a.change24h / 100 * 4, 0.012)} height={30} fill={false} color={up ? colors.gain : colors.loss} />
            <Gain value={a.change24h} style={{ fontSize: 14 }} />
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
          <Pressable key={t.id} onPress={() => onOpen(t)} style={({ pressed }) => [s.resolved, { borderColor: called ? colors.gainSoft : colors.line }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Avatar name={t.authorHandle} size={24} />
              <Text style={[type.small, { color: colors.ink, fontWeight: '600', flex: 1 }]} numberOfLines={1}>@{t.authorHandle}</Text>
              <Badge label={called ? 'Called it ✓' : 'Missed ✗'} tone={called ? 'gain' : 'loss'} />
            </View>
            <Text style={[type.h3, { fontSize: 15, lineHeight: 20 }]} numberOfLines={2}>“{t.text}”</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Gain value={g} style={{ fontSize: 18 }} />
              <Text style={type.small}>{shortDate(t.resolvesAt)}</Text>
            </View>
          </Pressable>
        );
      })}
    </Strip>
  );
}

const s = StyleSheet.create({
  mover: { width: 132, backgroundColor: colors.card, borderRadius: radius.md + 2, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: 6 },
  resolved: { width: 248, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1.5, padding: space.lg, gap: space.sm },
});
