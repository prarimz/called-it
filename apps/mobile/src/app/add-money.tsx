import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Chip, Screen, TopBar } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { Toast } from '@/components/Toast';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useStore, type PayMethod } from '@/state/store';
import { usd } from '@/lib/format';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const AMOUNTS = [50, 100, 250, 500];
const METHODS: { id: PayMethod; label: string; hint: string; icon: IconName }[] = [
  { id: 'applepay', label: 'Apple Pay', hint: 'Instant', icon: 'apple' },
  { id: 'card', label: 'Debit or credit card', hint: 'Instant', icon: 'card' },
  { id: 'bank', label: 'Bank transfer', hint: '1–2 days', icon: 'bank' },
  { id: 'usdc', label: 'USDC', hint: 'Real money · send from any Solana app', icon: 'dollar' },
];

export default function AddMoney() {
  const { next, method: wanted } = useLocalSearchParams<{ next?: 'take' | 'portfolio'; method?: PayMethod }>();
  const { cash, addMoney, user } = useStore();
  const [amount, setAmount] = useState(100);
  const [method, setMethod] = useState<PayMethod>(wanted === 'usdc' ? 'usdc' : 'applepay');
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

  // Only USDC is real money today. Everything else tops up practice money,
  // and the button says so rather than looking like a charge.
  const footer =
    method === 'usdc' ? (
      <Button variant="ink" label={usdc ? 'Done' : 'I’ll send it later'} onPress={() => router.back()} />
    ) : (
      <Button variant="primary" label={`Add ${usd(amount, { cents: false })} practice money`} onPress={done} />
    );

  return (
    <Screen footer={footer}>
      <TopBar title="Add money" />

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

      <View style={s.practice}>
        <Text style={s.practiceTitle}>Practice money</Text>
        <Text style={type.small}>Calls run on practice money for now, valued on real prices. Real trading is coming next.</Text>
      </View>
      </>)}

      <View accessibilityRole="radiogroup" accessibilityLabel="Pay with">
        <Text style={[type.section, { marginBottom: space.sm }]}>Pay with</Text>
        {METHODS.map((m) => {
          const on = m.id === method;
          return (
            <Pressable key={m.id} onPress={() => setMethod(m.id)} accessibilityRole="radio" aria-checked={on} style={[s.method, m.id !== METHODS[0].id && s.divider]}>
              <View style={s.methodIcon}><Icon name={m.icon} size={22} /></View>
              <View style={{ flex: 1 }}>
                <Text style={type.h3}>{m.label}</Text>
                <Text style={type.small}>{m.hint}</Text>
              </View>
              <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
            </Pressable>
          );
        })}
      </View>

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
  method: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  practice: { gap: 2, borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: space.md },
  practiceTitle: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  deposit: { gap: space.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14 },
  address: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  copy: { alignSelf: 'flex-start', minWidth: 124, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  copyText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.white },
  watch: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gain },
  held: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  methodIcon: { width: 26, alignItems: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
});
