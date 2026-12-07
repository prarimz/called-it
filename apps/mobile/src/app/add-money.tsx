import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Chip, Screen, TextTabs, TopBar, goBack } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useStore, type PayMethod } from '@/state/store';
import { usd } from '@/lib/format';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const AMOUNTS = [50, 100, 250, 500];
// Two honest choices: practice money (free, no payment) or real USDC sent on-chain.
// Card, bank and Apple Pay aren't offered until real trading ships, so they aren't shown.
type Mode = 'practice' | 'usdc';
const MODES: { key: Mode; label: string }[] = [
  { key: 'practice', label: 'Practice money' },
  { key: 'usdc', label: 'Real USDC' },
];

export default function AddMoney() {
  const { next, method: wanted } = useLocalSearchParams<{ next?: 'take' | 'portfolio'; method?: PayMethod }>();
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
    if (next === 'take') router.replace('/take/new');
    else router.back();
  };

  // Practice money is free; the button says so rather than looking like a charge.
  const footer =
    method === 'usdc' ? (
      <Button variant="ink" label={usdc ? 'Done' : 'I’ll send it later'} onPress={() => router.back()} />
    ) : (
      <Button variant="primary" label={`Add ${usd(amount, { cents: false })} practice money`} onPress={done} />
    );

  return (
    <Screen footer={footer}>
      <TopBar title="Add money" />

      <TextTabs options={MODES} value={mode} onChange={setMode} size={15} />

      {method !== 'usdc' && (<>
      <View style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.lg }}>
        <Text style={[type.money, { fontFamily: fonts.bodyBold, fontSize: 52, lineHeight: 58, letterSpacing: -1.6 }]}>{usd(amount, { cents: false })}</Text>
        <Text style={type.small}>{cash > 0 ? `You have ${usd(cash)} ready to invest` : 'Start small. You can add more anytime.'}</Text>
      </View>

      <View style={[s.chips, { marginTop: -space.md }]}>
        {AMOUNTS.map((a) => (
          <Chip key={a} label={`$${a}`} selected={a === amount} onPress={() => setAmount(a)} />
        ))}
      </View>

      <Text style={[type.small, { textAlign: 'center' }]}>Free to use. No card needed. Calls are valued on live prices.</Text>
      </>)}

      {method === 'usdc' ? (
        user?.wallet ? (
          <View style={s.deposit}>
            <Text style={type.h3}>Your account address</Text>
            <Text style={s.address} selectable>{user.wallet}</Text>
            <Text style={type.small}>Send USDC on Solana to this address. It’s yours; only you can move it.</Text>
            <View style={s.watch}>
              <View style={[s.dot, usdc === null && { backgroundColor: colors.faint }]} />
              <Text style={[type.small, { flex: 1 }]}>{usdc === null ? 'Checking your account…' : 'Watching for deposits'}</Text>
              <Text style={s.held}>{usdc === null ? '—' : `${usd(usdc, { cents: true })} USDC`}</Text>
            </View>
            <Pressable onPress={copyAddress} accessibilityRole="button" hitSlop={5} style={({ pressed }) => [s.copy, pressed && { opacity: 0.8 }]}>
              <Text style={s.copyText}>{copied ? 'Copied' : 'Copy address'}</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={type.small}>Sign in with Google or email to get your own account address for USDC.</Text>
        )
      ) : null}
      <Toast message={arrived !== null ? `${usd(arrived, { cents: true })} USDC arrived` : null} />
    </Screen>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  deposit: { gap: space.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14 },
  address: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  copy: { alignSelf: 'flex-start', minWidth: 124, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  copyText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.white },
  watch: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gain },
  held: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
});
