import { useEffect, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { Button, Chip, Group, Screen, TextTabs, TopBar, goBack } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useStore, type PayMethod } from '@/state/store';
import { usd } from '@/lib/format';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const AMOUNTS = [50, 100, 250, 500];
// A wallet address is one long token; let it break anywhere on web instead of overflowing.
const breakAll: TextStyle = Platform.OS === 'web' ? ({ wordBreak: 'break-all' } as TextStyle) : {};
// Two honest choices: practice money (free, no payment) or real USDC sent on-chain.
// Card, bank and Apple Pay aren't offered until real trading ships, so they aren't shown.
type Mode = 'practice' | 'usdc';
const MODES: { key: Mode; label: string }[] = [
  { key: 'practice', label: 'Add to balance' },
  { key: 'usdc', label: 'Send USDC' },
];

function AddMoney() {
  const { method: wanted } = useLocalSearchParams<{ method?: PayMethod }>();
  const { cash, addMoney, user } = useStore();
  const [amount, setAmount] = useState(100);
  const [mode, setMode] = useState<Mode>(wanted === 'usdc' ? 'usdc' : 'practice');
  const method: PayMethod = mode === 'usdc' ? 'usdc' : 'card';
  const [copied, setCopied] = useState(false);
  // Only watch the chain while the USDC option is open.
  const { usdc, arrived, clearArrived } = useUsdcBalance(method === 'usdc' ? user?.wallet : undefined);
  useEffect(() => {
    if (arrived === null) return;
    const t = setTimeout(clearArrived, 2600);
    return () => clearTimeout(t);
  }, [arrived, clearArrived]);
  const copyAddress = async () => {
    try {
      await (globalThis as { navigator?: Navigator }).navigator?.clipboard?.writeText(user?.wallet ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // address is visible to copy by hand
    }
  };

  const done = () => {
    addMoney(amount, method);
    router.back();
  };

  // Practice money is free; the button says so rather than looking like a charge.
  const footer =
    method === 'usdc' ? (
      <Button variant="ink" label={!user?.wallet ? 'Back' : usdc ? 'Done' : 'I’ll send it later'} onPress={() => router.back()} />
    ) : (
      <Button variant="primary" label={`Add ${usd(amount, { cents: false })}`} onPress={done} />
    );

  return (
    <Screen footer={footer}>
      <TopBar title="Add money" />

      <TextTabs options={MODES} value={mode} onChange={setMode} size={15} />

      {method !== 'usdc' && (
        <View style={s.practice}>
          <View style={s.hero}>
            <Text style={s.amount} accessibilityLiveRegion="polite">{usd(amount, { cents: false })}</Text>
          </View>
          <View style={s.chips}>
            {AMOUNTS.map((a) => (
              <Chip key={a} label={`$${a}`} selected={a === amount} onPress={() => setAmount(a)} />
            ))}
          </View>
          <Text style={[type.small, { textAlign: 'center' }]}>Free. No card needed.</Text>
          {/* Where it lands: what you have now, and after. */}
          <Group style={{ paddingHorizontal: space.lg, marginTop: space.md }}>
            <View style={s.line}>
              <Text style={type.body}>Cash to invest now</Text>
              <Text style={[type.body, s.num]}>{usd(cash, { cents: true })}</Text>
            </View>
            <View style={[s.line, s.divider]}>
              <Text style={[type.body, { fontFamily: fonts.bodySemi }]}>After this</Text>
              <Text style={[type.body, s.num, { fontFamily: fonts.bodySemi }]}>{usd(cash + amount, { cents: true })}</Text>
            </View>
          </Group>
          <Text style={[type.meta, { textAlign: 'center' }]}>It goes to your cash. Put it into a call, or double down on one you have.</Text>
        </View>
      )}

      {method === 'usdc' ? (
        user?.wallet ? (
          <View style={s.deposit}>
            <Text style={type.label}>Your USDC address</Text>
            <Text style={[s.address, breakAll]} selectable>{user.wallet}</Text>
            <Text style={type.small}>Send USDC on Solana only. Only you can move it.</Text>
            <View style={s.watch}>
              <View style={[s.dot, usdc === null && { backgroundColor: colors.faint }]} />
              <Text style={[type.small, { flex: 1 }]} accessibilityLiveRegion="polite">{usdc === null ? 'Checking…' : 'Watching for deposits'}</Text>
              <Text style={s.held}>{usdc === null ? '—' : `${usd(usdc, { cents: true })} USDC`}</Text>
            </View>
            <Pressable
              onPress={copyAddress}
              accessibilityRole="button"
              accessibilityLabel={copied ? 'Address copied' : 'Copy address'}
              hitSlop={4}
              style={({ pressed }) => [s.copy, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
            >
              <Text style={s.copyText}>{copied ? 'Copied' : 'Copy address'}</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={[type.small, { paddingTop: space.lg }]}>Sign in to get your USDC address.</Text>
        )
      ) : null}
      <Toast message={arrived !== null ? `${usd(arrived, { cents: true })} USDC arrived` : null} />
    </Screen>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  num: { fontVariant: ['tabular-nums'] },
  practice: { gap: space.lg, paddingTop: space.lg },
  hero: { alignItems: 'center', gap: space.xs },
  amount: { ...type.money, fontSize: 56, lineHeight: 62, letterSpacing: -1.4 },
  balance: { ...type.small, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: space.sm },
  deposit: { gap: space.sm, marginTop: space.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg + space.xs, padding: space.lg },
  address: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  copy: { alignSelf: 'flex-start', marginTop: space.xs, minWidth: 124, height: 36, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  copyText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.onPrimary },
  watch: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gain },
  held: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
});

export default function AddMoneyScreen() {
  return (
    <NeedsAccount>
      <AddMoney />
    </NeedsAccount>
  );
}
