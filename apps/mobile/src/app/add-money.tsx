import { useEffect, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { AmountPicker, Button, Group, Screen, TopBar, MoneyButton } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { Toast } from '@/components/Toast';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useStore } from '@/state/store';
import { KIND_LABEL, rails, SOURCE_ICON, sourceLabel, type FundingSource, type SourceKind } from '@/lib/funding';
import { usd } from '@/lib/format';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const AMOUNTS = [50, 100, 250, 500];
// A wallet address is one long token; let it break anywhere on web instead of overflowing.
const breakAll: TextStyle = Platform.OS === 'web' ? ({ wordBreak: 'break-all' } as TextStyle) : {};
// Money comes from a bank account, a debit card, Apple Pay or a USDC wallet. The sources and
// their fees come from lib/funding, so the real rails plug in there when trading ships.

function AddMoney() {
  const { method: wanted, amount: asked } = useLocalSearchParams<{ method?: SourceKind; amount?: string }>();
  const { cash, addMoney, user } = useStore();
  const sources = rails.sources();
  // Opened to cover a shortfall: that amount, picked.
  const [amount, setAmount] = useState(() => Math.max(1, Math.round(Number(asked)) || 100));
  const [source, setSource] = useState<FundingSource>(sources.find((x) => x.kind === wanted) ?? sources[0]);
  const [picking, setPicking] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const method = source.kind;
  const fee = rails.fee(source, amount);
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

  // Confirm it landed, then go back to wherever you came from (Home, Portfolio, or the call you were putting money into).
  const done = () => {
    addMoney(amount, source);
    setAdded(`${usd(amount, { cents: false })} added to your cash`);
    setTimeout(() => router.back(), 900);
  };

  const footer =
    method === 'usdc' ? (
      <Button variant="ink" label={!user?.wallet ? 'Back' : usdc ? 'Done' : 'I’ll send it later'} onPress={() => router.back()} />
    ) : (
      <MoneyButton variant="primary" label={amount > 0 ? `Add ${usd(amount, { cents: false })}` : 'Enter an amount'} disabled={amount <= 0 || added !== null} onPress={done} />
    );

  return (
    <Screen footer={footer}>
      <TopBar title="Add money" />

      {method !== 'usdc' && (
        <View style={s.cash}>
          <View style={s.hero}>
            <Text style={s.amount} accessibilityLiveRegion="polite">{usd(amount, { cents: false })}</Text>
          </View>
          <AmountPicker options={AMOUNTS} value={amount} onChange={setAmount} center />
        </View>
      )}

      {/* Where it comes from, and what happens. */}
      <Group style={{ paddingHorizontal: space.lg }}>
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`From ${sourceLabel(source)}. Change`} style={({ pressed }) => [s.line, pressed && { opacity: 0.6 }]}>
          <Text style={type.body}>From</Text>
          <View style={s.from}>
            <Icon name={SOURCE_ICON[source.kind]} size={18} color={colors.muted} />
            <Text style={[type.body, { fontFamily: fonts.bodySemi }]} numberOfLines={1}>{sourceLabel(source)}</Text>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </View>
        </Pressable>
        {method !== 'usdc' && (
          <>
            <View style={[s.line, s.divider]}>
              <Text style={type.body}>Arrives</Text>
              <Text style={type.body}>{source.arrives}</Text>
            </View>
            <View style={[s.line, s.divider]}>
              <Text style={type.body}>Fee</Text>
              <Text style={[type.body, s.num]}>{usd(fee, { cents: true })}</Text>
            </View>
            <View style={[s.line, s.divider]}>
              <Text style={[type.body, { fontFamily: fonts.bodySemi }]}>Cash after</Text>
              <Text style={[type.body, s.num, { fontFamily: fonts.bodySemi }]}>{usd(cash + amount - fee, { cents: true })}</Text>
            </View>
          </>
        )}
      </Group>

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
      <Sheet visible={picking} onClose={() => setPicking(false)} title="Add money from">
        <Group>
          {sources.map((x, i) => (
            <Pressable
              key={x.id}
              onPress={() => {
                setSource(x);
                setPicking(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: x.id === source.id }}
              style={({ pressed }) => [s.option, i > 0 && s.divider, pressed && { backgroundColor: colors.fill }]}
            >
              <View style={s.optionIcon}><Icon name={SOURCE_ICON[x.kind]} size={18} color={colors.ink} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.body, { fontFamily: fonts.bodyMedium }]}>{KIND_LABEL[x.kind]}</Text>
                <Text style={type.meta}>{x.kind === 'usdc' ? 'Send USDC on Solana' : x.last4 ? `${sourceLabel(x)} · ${x.arrives.toLowerCase()}` : x.arrives}</Text>
              </View>
              {x.id === source.id && <Icon name="check" size={18} color={colors.accent} />}
            </Pressable>
          ))}
        </Group>
      </Sheet>
      <Toast message={added ?? (arrived !== null ? `${usd(arrived, { cents: true })} USDC arrived` : null)} />
    </Screen>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  num: { fontVariant: ['tabular-nums'] },
  cash: { gap: space.lg, paddingTop: space.lg },
  from: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 60 },
  optionIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: space.xs },
  amount: type.money,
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
