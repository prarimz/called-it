import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Button, Screen } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { LogoStack } from '@/components/AssetLogo';
import { LineChart } from '@/components/LineChart';
import { useStore, type SignInMethod } from '@/state/store';
import { useAuth } from '@/lib/auth';
import { walk } from '@/lib/mockData';
import { colors, fonts, radius, space, type } from '@/lib/theme';

// One real-looking finished take, shown as a receipt: the product, not a pitch.
const RECEIPT = {
  handle: 'maya',
  name: 'Maya',
  text: 'Chip makers beat the market this half',
  called: 'Jun 3',
  resolved: 'Dec 1',
  holdings: ['nvda', 'tsm', 'msft', 'gold'],
  gain: 34.1,
  history: walk(29, 40, 100, 0.36, 0.03),
};

export default function Welcome() {
  const { user, signIn } = useStore();
  const auth = useAuth();
  if (user) return <Redirect href="/home" />;

  const go = (m: SignInMethod) => {
    // Web: real accounts through Privy. Native: the mock until Privy's Expo SDK is set up.
    if (auth.real) {
      if (m === 'email') router.push('/sign-in');
      else auth.oauth(m).catch(() => {});
      return;
    }
    signIn(m);
    router.push('/add-money?next=take');
  };

  return (
    <Screen
      footer={
        <>
          {/* Apple sign-in needs Apple developer credentials in Privy; web offers Google and email for now. */}
          {!auth.real && <Button variant="ink" label="Continue with Apple" icon="apple" onPress={() => go('apple')} />}
          <Button variant={auth.real ? 'ink' : 'secondary'} label="Continue with Google" icon="google" onPress={() => go('google')} />
          <Pressable onPress={() => go('email')} style={s.emailLink} accessibilityRole="button">
            <Text style={[type.body, { fontFamily: fonts.bodyMedium, color: colors.muted }]}>Use email instead</Text>
          </Pressable>
          {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={[type.small, { color: colors.loss, textAlign: 'center' }]}>{auth.error}</Text> : null}
        </>
      }
    >
      <Text style={s.wordmark}>
        called it<Text style={{ color: colors.accent }}>.</Text>
      </Text>

      <View style={s.receipt}>
        <View style={s.stamp} accessibilityLabel="Called it">
          <Text style={s.stampText}>CALLED IT ✓</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Avatar name={RECEIPT.name} size={22} />
          <Text style={s.meta}>@{RECEIPT.handle} · {RECEIPT.called}</Text>
        </View>

        <Text style={s.quote}>{RECEIPT.text}</Text>

        <LineChart data={RECEIPT.history} height={64} fill={false} baseline color={colors.gain} />

        <View style={s.tear} />

        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <LogoStack ids={RECEIPT.holdings} size={24} />
          <Text style={[s.meta, { marginLeft: space.sm, flex: 1 }]}>Settled {RECEIPT.resolved}</Text>
          <Text style={s.result}>+{RECEIPT.gain.toFixed(1)}%</Text>
        </View>
      </View>

      <View style={{ gap: space.md }}>
        <Text style={s.headline}>Invest in what you believe.</Text>
        <Text style={s.sub}>
          Write what you think happens next. We turn it into a portfolio of real stocks, crypto and gold, keep it on track, and tell you if you called it.
        </Text>
      </View>

      <View style={s.note}>
        <Icon name="shield" size={15} color={colors.muted} />
        <Text style={[type.small, { flex: 1 }]}>Calls run on practice money for now, valued on live prices. Sell anytime.</Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  wordmark: { fontFamily: fonts.heading, fontSize: 21, letterSpacing: -0.8, color: colors.ink },
  receipt: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
    marginTop: space.sm,
  },
  stamp: {
    position: 'absolute',
    top: 14,
    right: 12,
    borderWidth: 2,
    borderColor: colors.gain,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    transform: [{ rotate: '-6deg' }],
    zIndex: 1,
  },
  stampText: { fontFamily: fonts.heading, color: colors.gain, fontSize: 12, letterSpacing: 1.4 },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted },
  quote: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.6, color: colors.ink, paddingRight: 72 },
  tear: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.line, marginHorizontal: -space.lg },
  result: { fontFamily: fonts.bodyBold, fontSize: 22, letterSpacing: -0.5, color: colors.gain, fontVariant: ['tabular-nums'] },
  headline: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 42, letterSpacing: -1.8, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.muted },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  emailLink: { alignItems: 'center', justifyContent: 'center', height: 40 },
});
