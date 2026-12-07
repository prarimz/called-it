import { Redirect, router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { WelcomeSlides } from '@/components/WelcomeSlides';
import { useStore, type SignInMethod } from '@/state/store';
import { useAuth } from '@/lib/auth';
import { colors, fonts, space } from '@/lib/theme';

// Text on the dark welcome background (see mockups/foresia/welcome_bg.py).
const ON_DARK = { ink: colors.white, sub: 'rgba(255,255,255,0.72)', faint: 'rgba(255,255,255,0.56)', error: '#FF8A7A' } as const;

export default function Welcome() {
  const { user, signIn } = useStore();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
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
    <View style={s.bg}>
      {/* Background in its own clipped layer, not ImageBackground: on web the image's hidden
          full-size <img> made the screen's box scrollable, so changing slides scrolled everything. */}
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
        <Image source={require('../../assets/welcome-bg.jpg')} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
      </View>
      <StatusBar style="light" />

      {/* Swipeable intro: the brand first, then the product in three pictures. */}
      <View style={s.column}>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <WelcomeSlides />
      </View>

      <View style={[s.bottom, { paddingBottom: insets.bottom + space.lg }]}>

        {/* Apple sign-in needs Apple developer credentials in Privy; web offers Google and email for now. */}
        {!auth.real && <Button variant="light" label="Continue with Apple" icon="apple" onPress={() => go('apple')} />}
        <Button variant={auth.real ? 'light' : 'glass'} label="Continue with Google" icon="google" onPress={() => go('google')} />
        <Pressable
          onPress={() => go('email')}
          style={({ pressed }) => [s.emailLink, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel="Continue with email"
        >
          <Text style={s.email}>Use email instead</Text>
        </Pressable>
        {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={s.error}>{auth.error}</Text> : null}

        <View style={s.note}>
          <Icon name="shield" size={13} color={ON_DARK.faint} />
          <Text style={s.noteText}>Practice money · live prices</Text>
        </View>
      </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#080C0B', overflow: 'hidden' },
  // Phone-width column, centered on big screens over the full-bleed background.
  column: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  bottom: { paddingHorizontal: space.xl, gap: space.sm },
  emailLink: { alignItems: 'center', justifyContent: 'center', height: 44 },
  email: { fontFamily: fonts.bodyMedium, fontSize: 15, color: ON_DARK.sub },
  error: { fontFamily: fonts.body, fontSize: 13, color: ON_DARK.error, textAlign: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: space.xs },
  noteText: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: ON_DARK.faint },
});
