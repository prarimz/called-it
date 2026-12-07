import { useState } from 'react';
import { takeTitle } from '@/lib/themes';
import { guardrailSummary } from '@/components/Guardrails';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Screen, TabHeader, TextTabs, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { useAuth } from '@/lib/auth';
import { gainPct, usd } from '@/lib/format';
import { takeEarnings } from '@/lib/rewards';
import { colors, fonts, space, type } from '@/lib/theme';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';

export default function Profile() {
  const { user, cash, takes, totalValue, signOut, setTakeAutopilot, quickCopyUsd, setQuickCopyUsd } = useStore();
  const auth = useAuth();
  const [copied, setCopied] = useState(false);
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });
  const counted = useCountUp(totalValue);
  if (!user) return null;

  const called = takes.filter((t) => t.status === 'called').length;
  const missed = takes.filter((t) => t.status === 'missed').length;
  const live = takes.filter((t) => t.status === 'live').length;
  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const worth = takes.reduce((s, t) => s + t.valueUsd, 0);
  const change = worth - invested;
  const g = gainPct(invested, worth);
  const copyAccount = async () => {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      await nav?.clipboard?.writeText(user.wallet ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked; the address is still visible.
    }
  };
  const earned = takes.filter((t) => !t.copiedFromId).reduce((s, t) => s + takeEarnings(t), 0);

  return (
    <Screen tabBar>
      <TabHeader title="Profile" />

      <View style={s.who}>
        <Avatar name={user.handle} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{user.name}</Text>
          <Text style={type.small}>@{user.handle}{user.email ? ` · ${user.email}` : ''}</Text>
        </View>
      </View>

      {user.wallet ? (
        <Pressable onPress={copyAccount} accessibilityRole="button" accessibilityLabel="Copy your account address" style={({ pressed }) => [s.account, pressed && { opacity: 0.7 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowLabel}>Your account{usdc !== null ? ` · ${usd(usdc, { cents: true })} real USDC` : ''}</Text>
            <Text style={s.address}>{user.wallet.slice(0, 6)}…{user.wallet.slice(-6)}</Text>
          </View>
          <Text style={[s.rowLabel, { color: colors.accent, fontFamily: fonts.bodySemi }]}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      ) : null}
      {user.wallet ? (
        <Pressable onPress={() => router.push('/add-money?method=usdc')} accessibilityRole="button" hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: -space.sm }}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent }}>Add USDC to your account</Text>
        </Pressable>
      ) : user.privyId ? (
        <Text style={type.small}>Setting up your account…</Text>
      ) : null}

      <View style={{ gap: 2 }}>
        <Text style={s.rowLabel}>Practice balance</Text>
        <Text style={s.balance}>{usd(counted, { cents: true })}</Text>
        <Text style={[s.today, { color: invested > 0 && Math.abs(change) >= 0.005 ? (change >= 0 ? colors.gain : colors.loss) : colors.muted }]}>
          {invested === 0
            ? 'Nothing invested yet'
            : Math.abs(change) < 0.005
              ? 'No change yet'
              : `${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%) all time`}
        </Text>
      </View>

      {/* Your record sits right under the money: it's the point of the app. */}
      <View style={s.stats}>
        <BigStat value={called + missed ? `${Math.round((called / (called + missed)) * 100)}%` : '—'} label="hit rate" />
        <BigStat value={String(live)} label="live calls" />
        <BigStat value={usd(earned, { cents: false })} label="earned" />
      </View>

      <View style={s.flat}>
        {/* The breakdown only once there's something to break down; before that it was four $0.00s. */}
        {invested > 0 || earned > 0 ? (
          <>
            <Row label="Cash to invest" value={usd(cash, { cents: true })} />
            <Row label="In calls" value={usd(worth, { cents: true })} divider />
            <Row label="Earned from backers" value={usd(earned, { cents: true })} divider />
          </>
        ) : null}
        <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" style={({ pressed }) => [s.row, (invested > 0 || earned > 0) && s.divider, pressed && { opacity: 0.6 }]}>
          <Text style={[s.rowLabel, { color: colors.accent, fontFamily: fonts.bodySemi }]}>Add money</Text>
          <Icon name="chevron-right" size={16} color={colors.accent} />
        </Pressable>
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>One-tap backing</Text>
        <Text style={type.small}>{quickCopyUsd ? `Tapping Believe puts $${quickCopyUsd} into the call right away.` : 'Off. Tapping Believe opens the call so you can look before you put money in.'}</Text>
        <TextTabs size={15} options={[0, 25, 50, 100].map((a) => ({ key: a, label: a ? `$${a}` : 'Off' }))} value={quickCopyUsd} onChange={setQuickCopyUsd} />
      </View>


      {takes.length > 0 && (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs }}>
            <Text style={type.section}>Agent</Text>
            <Pressable onPress={() => router.push('/agent')} accessibilityRole="link" hitSlop={8}>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent }}>What it can do</Text>
            </Pressable>
          </View>
          <View style={s.flat}>
            {takes.map((t, i) => (
              <View key={t.id} style={i > 0 ? s.divider : undefined}>
                <Toggle label={takeTitle(t)} hint={guardrailSummary(t.autopilot)} value={t.autopilot.enabled} onChange={(enabled) => setTakeAutopilot(t.id, { ...t.autopilot, enabled })} />
              </View>
            ))}
          </View>
        </View>
      )}

      <Pressable onPress={async () => { await auth.logout(); signOut(); router.replace('/'); }} accessibilityRole="button" hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} style={({ pressed }) => [{ alignSelf: 'flex-start' }, pressed && { opacity: 0.6 }]}>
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

function BigStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.bigStat}>{value}</Text>
      <Text style={[type.small, { fontSize: 12 }]}>{label}</Text>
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
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 12 },
  address: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontFamily: fonts.headingSemi, fontSize: 22, letterSpacing: -0.3, color: colors.ink },
  balance: { fontFamily: fonts.bodyBold, fontSize: 36, lineHeight: 42, letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'] },
  today: { fontFamily: fonts.bodyMedium, fontSize: 14, fontVariant: ['tabular-nums'] },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  record: { flexDirection: 'row', gap: space.lg },
  stats: { flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  bigStat: { fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink, fontVariant: ['tabular-nums'] },
  statText: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  statNum: { fontFamily: fonts.bodyBold, fontSize: 14, fontVariant: ['tabular-nums'] },
});
