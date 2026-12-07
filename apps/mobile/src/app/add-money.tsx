import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Chip, Screen, TopBar } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { useStore, type PayMethod } from '@/state/store';
import { usd } from '@/lib/format';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const AMOUNTS = [50, 100, 250, 500];
const METHODS: { id: PayMethod; label: string; hint: string; icon: IconName }[] = [
  { id: 'applepay', label: 'Apple Pay', hint: 'Instant', icon: 'apple' },
  { id: 'card', label: 'Debit or credit card', hint: 'Instant · 1.5% fee', icon: 'card' },
  { id: 'bank', label: 'Bank transfer', hint: '1–2 days · free', icon: 'bank' },
  { id: 'usdc', label: 'USDC', hint: 'Send digital dollars you already hold', icon: 'dollar' },
];

export default function AddMoney() {
  const { next } = useLocalSearchParams<{ next?: 'take' | 'portfolio' }>();
  const { cash, addMoney } = useStore();
  const [amount, setAmount] = useState(100);
  const [method, setMethod] = useState<PayMethod>('applepay');

  const done = () => {
    addMoney(amount, method);
    if (next === 'take') router.replace('/take/new');
    else router.back();
  };

  const payLabel = method === 'applepay' ? `Pay ${usd(amount, { cents: false })} with Apple Pay` : `Add ${usd(amount, { cents: false })}`;

  return (
    <Screen footer={<Button variant={method === 'applepay' ? 'ink' : 'primary'} icon={method === 'applepay' ? 'apple' : undefined} label={payLabel} onPress={done} />}>
      <TopBar title="Add money" />

      <View style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.lg }}>
        <Text style={[type.money, { fontFamily: fonts.bodyBold, fontSize: 52, lineHeight: 58, letterSpacing: -1.6 }]}>{usd(amount, { cents: false })}</Text>
        <Text style={type.small}>{cash > 0 ? `You have ${usd(cash)} ready to invest` : 'Start small. You can add more anytime.'}</Text>
      </View>

      <View style={s.chips}>
        {AMOUNTS.map((a) => (
          <Chip key={a} label={`$${a}`} selected={a === amount} onPress={() => setAmount(a)} />
        ))}
      </View>

      <View>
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
    </Screen>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  method: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  methodIcon: { width: 26, alignItems: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
});
