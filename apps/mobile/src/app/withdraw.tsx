import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { NeedsAccount } from '@/components/NeedsAccount';
import { AmountPicker, Button, Group, Screen, TopBar, MoneyButton } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Toast } from '@/components/Toast';
import { payoutAccount, rails, SOURCE_ICON, sourceLabel } from '@/lib/funding';
import { usd, wholeDollars } from '@/lib/format';
import { useStore } from '@/state/store';
import { colors, fonts, space, type } from '@/lib/theme';

const AMOUNTS = [100, 250, 500];

/** Cash out to your bank. Only cash can go; money in calls has to be sold first. */
function Withdraw() {
  const { cash, withdraw } = useStore();
  const to = payoutAccount();
  const max = wholeDollars(cash);
  const [amount, setAmount] = useState(Math.min(100, max));
  const [sent, setSent] = useState<string | null>(null);
  const ok = amount > 0 && amount <= max && Boolean(to) && sent === null;

  const done = () => {
    if (!ok) return;
    withdraw(amount);
    setSent(`${usd(amount, { cents: false })} on its way to your bank`);
    setTimeout(() => router.back(), 900);
  };

  return (
    <Screen footer={<MoneyButton label={amount > 0 ? `Withdraw ${usd(amount, { cents: false })}` : 'Enter an amount'} disabled={!ok} onPress={done} />}>
      <TopBar title="Withdraw" />
      <View style={s.cash}>
        <View style={{ alignItems: 'center' }}>
          <Text style={s.amount} accessibilityLiveRegion="polite">{usd(amount, { cents: false })}</Text>
        </View>
        {max > 0 ? (
          <AmountPicker options={AMOUNTS} value={amount} onChange={setAmount} max={cash} center onAddMoney={null} />
        ) : (
          <Text style={[type.small, { textAlign: 'center' }]}>You have no cash to withdraw. Sell a call first and its money comes back to your cash.</Text>
        )}
      </View>
      {to && (
        <Group style={{ paddingHorizontal: space.lg }}>
          <View style={s.line}>
            <Text style={type.body}>To</Text>
            <View style={s.to}>
              <Icon name={SOURCE_ICON[to.kind]} size={18} color={colors.muted} />
              <Text style={[type.body, { fontFamily: fonts.bodySemi }]} numberOfLines={1}>{sourceLabel(to)}</Text>
            </View>
          </View>
          <View style={[s.line, s.divider]}>
            <Text style={type.body}>Arrives</Text>
            <Text style={type.body}>In {rails.withdrawArrives}</Text>
          </View>
          <View style={[s.line, s.divider]}>
            <Text style={type.body}>Available to withdraw</Text>
            <Text style={[type.body, s.num, { fontFamily: fonts.bodySemi }]}>{usd(Math.max(0, cash), { cents: true })}</Text>
          </View>
        </Group>
      )}
      <Text style={type.meta}>Only cash can be withdrawn. Money in calls comes back to your cash when you sell or the call ends.</Text>
      <Toast message={sent} />
    </Screen>
  );
}

const s = StyleSheet.create({
  cash: { gap: space.lg, paddingTop: space.lg },
  amount: type.money,
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  to: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  num: { fontVariant: ['tabular-nums'] },
});

export default function WithdrawScreen() {
  return (
    <NeedsAccount>
      <Withdraw />
    </NeedsAccount>
  );
}
