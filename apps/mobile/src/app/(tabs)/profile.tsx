import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Screen, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space, type } from '@/lib/theme';

export default function Profile() {
  const { user, cash, takes, totalValue, signOut, setTakeAutopilot } = useStore();
  if (!user) return null;

  const called = takes.filter((t) => t.status === 'called').length;
  const missed = takes.filter((t) => t.status === 'missed').length;
  const live = takes.filter((t) => t.status === 'live').length;
  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const worth = takes.reduce((s, t) => s + t.valueUsd, 0);
  const change = worth - invested;
  const g = gainPct(invested, worth);

  return (
    <Screen tabBar>
      <View style={s.who}>
        <Avatar name={user.name} size={32} />
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{user.name}</Text>
          <Text style={type.small}>@{user.handle}</Text>
        </View>
      </View>

      <View style={{ gap: 2 }}>
        <Text style={s.balance}>{usd(totalValue, { cents: true })}</Text>
        <Text style={[s.today, { color: invested > 0 ? (change >= 0 ? colors.gain : colors.loss) : colors.muted }]}>
          {invested > 0 ? `${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%) all time` : 'Nothing invested yet'}
        </Text>
      </View>

      <View style={s.flat}>
        <Row label="Cash to invest" value={usd(cash, { cents: true })} />
        <Row label="In takes" value={usd(worth, { cents: true })} divider />
        <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" style={({ pressed }) => [s.row, s.divider, pressed && { opacity: 0.6 }]}>
          <Text style={[s.rowLabel, { color: colors.accent, fontFamily: fonts.bodySemi }]}>Add money</Text>
          <Icon name="chevron-right" size={16} color={colors.accent} />
        </Pressable>
      </View>

      <View style={s.record}>
        <Stat value={live} label="live" />
        <Stat value={called} label="called" color={colors.gain} />
        <Stat value={missed} label="missed" color={colors.loss} />
      </View>

      {takes.length > 0 && (
        <View>
          <Text style={[type.section, { marginBottom: space.xs }]}>Autopilot</Text>
          <View style={s.flat}>
            {takes.map((t, i) => (
              <View key={t.id} style={i > 0 ? s.divider : undefined}>
                <Toggle label={t.text} hint={t.autopilot.enabled ? 'Rebalancing on its own' : 'Paused'} value={t.autopilot.enabled} onChange={(enabled) => setTakeAutopilot(t.id, { ...t.autopilot, enabled })} />
              </View>
            ))}
          </View>
        </View>
      )}

      <Pressable onPress={() => { signOut(); router.replace('/'); }} accessibilityRole="button" style={({ pressed }) => [{ alignSelf: 'flex-start' }, pressed && { opacity: 0.6 }]}>
        <Text style={[type.body, { color: colors.loss, fontFamily: fonts.bodySemi }]}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}

function Row({ label, value, divider }: { label: string; value: string; divider?: boolean }) {
  return (
    <View style={[s.row, divider && s.divider]}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value}</Text>
    </View>
  );
}

function Stat({ value, label, color = colors.ink }: { value: number; label: string; color?: string }) {
  return (
    <Text style={s.statText}>
      <Text style={[s.statNum, { color }]}>{value}</Text> {label}
    </Text>
  );
}

const s = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2 },
  name: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  balance: { fontFamily: fonts.bodyBold, fontSize: 36, lineHeight: 42, letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'] },
  today: { fontFamily: fonts.bodyMedium, fontSize: 14, fontVariant: ['tabular-nums'] },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  record: { flexDirection: 'row', gap: space.lg },
  statText: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  statNum: { fontFamily: fonts.bodyBold, fontSize: 14, fontVariant: ['tabular-nums'] },
});
