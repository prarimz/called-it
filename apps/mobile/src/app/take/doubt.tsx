import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AmountPicker, Avatar, Button, EmptyState, Group, Screen, TopBar, MoneyButton } from '@/components/ui';
import { LogoStack } from '@/components/AssetLogo';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { makerRecord, recordLabel } from '@/lib/rewards';
import { believePct, timeLeft } from '@/lib/topics';
import { useNewsRead } from '@/lib/newsReads';
import { ReadLabel } from '@/components/NewsRead';
import { gainPct, usd, available } from '@/lib/format';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { colors, fonts, oneLine, space, type, gainTone } from '@/lib/theme';

const AMOUNTS = [25, 50, 100, 250];

/**
 * Doubt a call: put money against it. The position moves opposite to the call's
 * portfolio, so it gains when the call is going wrong. It can't lose more than you put in.
 */
function DoubtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trending, resolved, remote, takes, cash, doubtTake } = useStore();
  const [amount, setAmount] = useState(50);
  const srcFound = [...trending, ...resolved, ...Object.values(remote), ...takes].find((t) => t.id === id);
  const read = useNewsRead(srcFound);
  const src = [...trending, ...resolved, ...Object.values(remote), ...takes].find((t) => t.id === id);

  if (!src) return <Screen><TopBar /><EmptyState title="We couldn’t find that call" /></Screen>;
  if (src.status !== 'live') return <Screen><TopBar /><EmptyState title="This call has ended" body="You can only doubt a call while it’s live." /></Screen>;

  const g = gainPct(src.investedUsd, src.valueUsd);
  const yes = believePct(src);
  const enough = cash >= amount;
  const picked = amount > 0;
  const ten = amount * 0.1;
  const confirm = () => {
    const t = doubtTake(src, amount);
    // A clear "you're in" moment, then the share card in doubt mode.
    if (t) {
      router.replace(`/take/${t.id}`);
      router.push(`/take/share?id=${t.id}&fresh=1`);
    }
  };

  return (
    <Screen
      footer={
        <View style={{ gap: space.sm }}>
          {picked && !enough ? (
            <Button label="Add money" icon="plus" onPress={() => router.push('/add-money')} />
          ) : (
            <MoneyButton label={picked ? `Doubt with ${usd(amount, { cents: false })}` : 'Enter an amount'} disabled={!picked} onPress={confirm} />
          )}
          <Text style={[type.meta, { textAlign: 'center' }]}>{available(cash)} cash to invest</Text>
        </View>
      }
    >
      <TopBar title="Doubt this call" />

      <Group style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={src.authorHandle} size={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.label, oneLine, { color: colors.ink, fontFamily: fonts.bodySemi }]} numberOfLines={1}>@{src.authorHandle}</Text>
            <Text style={[type.meta, oneLine]} numberOfLines={1}>{recordLabel(makerRecord(src.authorHandle))} · {src.copies.toLocaleString()} backing</Text>
          </View>
          <Text style={[s.num, { color: gainTone(g) }]}>{g >= 0 ? '+' : '−'}{Math.abs(g).toFixed(1)}%</Text>
        </View>
        <Text style={type.section}>{takeTitle(src)}</Text>
        <Text style={type.small}>“{src.text}”</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <LogoStack ids={src.portfolio.holdings.filter((h) => h.assetId !== 'usd').map((h) => h.assetId)} size={22} ring={colors.card} />
          <Text style={[type.meta, { marginLeft: 'auto' }]}>{timeLeft(src.resolvesAt)}</Text>
        </View>
        {yes !== null && (
          <View style={{ gap: 6 }}>
            <View style={s.split} accessible accessibilityLabel={`${yes}% back, ${100 - yes}% doubt`}>
              <View style={{ flex: yes, backgroundColor: colors.accent }} />
              <View style={{ flex: 100 - yes, backgroundColor: colors.line }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} aria-hidden importantForAccessibility="no-hide-descendants">
              <Text style={[type.small, { color: colors.accent, fontFamily: fonts.bodySemi }]}>{yes}% back</Text>
              <Text style={[type.small, { color: colors.ink, fontFamily: fonts.bodySemi }]}>{100 - yes}% doubt</Text>
            </View>
          </View>
        )}
      </Group>

      {/* The doubter's thesis is the maker's own "wrong if". */}
      <Group style={{ padding: space.lg, gap: 4 }}>
        <Text style={[type.label, { color: colors.loss, fontFamily: fonts.bodySemi }]}>They’re wrong if</Text>
        <Text style={type.body}>{src.portfolio.falsifier}</Text>
        {read && (
          <View style={{ marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line, gap: 4 }}>
            <ReadLabel status={read.read.status} prefix="Agent’s read: " />
            <Text style={type.small}>{read.read.summary}</Text>
            {read.sample ? <Text style={type.meta}>Sample read in this preview.</Text> : null}
          </View>
        )}
      </Group>

      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text style={type.section}>How a doubt works</Text>
          <Pressable onPress={() => router.push('/how')} accessibilityRole="link" hitSlop={8}>
            <Text style={s.link}>More</Text>
          </Pressable>
        </View>
        <Group>
          <Line icon="↓" tone={colors.gain} title={`If it falls 10%, you make ${usd(ten, { cents: false })}`} body="Your doubt moves the opposite way to the call’s holdings." first />
          <Line icon="↑" tone={colors.loss} title={`If it rises 10%, you lose ${usd(ten, { cents: false })}`} body="If the call plays out, your doubt shrinks." />
          <Line icon="0" tone={colors.muted} title={`The most you can lose is ${usd(amount, { cents: false })}`} body="What you put in. Sell any time before the call ends." />
        </Group>
      </View>

      <View style={{ gap: space.md }}>
        <Text style={type.section}>How much</Text>
        <AmountPicker options={AMOUNTS} value={amount} onChange={setAmount} max={cash} />
      </View>
    </Screen>
  );
}

function Line({ icon, tone, title, body, first }: { icon: string; tone: string; title: string; body: string; first?: boolean }) {
  return (
    <View style={[s.line, !first && s.divider]}>
      <View style={[s.icon, { borderColor: tone }]}><Text style={[s.iconText, { color: tone }]}>{icon}</Text></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.lineTitle}>{title}</Text>
        <Text style={type.meta}>{body}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  split: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  num: { fontFamily: fonts.bodySemi, fontSize: 15, fontVariant: ['tabular-nums'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  icon: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontFamily: fonts.bodySemi, fontSize: 13 },
  lineTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
});

export default function Doubt() {
  const gate = useRequireSignIn();
  return gate ?? <DoubtScreen />;
}
