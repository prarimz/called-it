import { useEffect, useRef } from 'react';
import { Redirect, router, useLocalSearchParams, usePathname } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { WelcomeSlides } from '@/components/WelcomeSlides';
import { Wordmark } from '@/components/Brand';
import { useDesktop } from '@/lib/layout';
import { useStore, type SignInMethod } from '@/state/store';
import { useAuth } from '@/lib/auth';
import { captureRef } from '@/lib/referrals';
import { goToLanding, holdNext, landingPath, safeNext, takeHeldNext } from '@/lib/landing';
import { colors, fonts, space } from '@/lib/theme';

// Text on the dark welcome background (see mockups/foresia/welcome_bg.py).
const ON_DARK = { ink: colors.white, sub: 'rgba(255,255,255,0.72)', faint: 'rgba(255,255,255,0.56)', error: '#FF8A7A' } as const;

export default function Welcome() {
  const { user, signIn, takes, takesLoaded } = useStore();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const path = usePathname();
  // Invite links land here as /?ref=<handle>; keep it until after sign-in.
  const { ref, next } = useLocalSearchParams<{ ref?: string; next?: string }>();
  // Where a signed-out visitor was headed (see useRequireSignIn); ignored unless it's an in-app path.
  const goingTo = safeNext(next);
  useEffect(() => captureRef(ref), [ref]);
  // Signed in (any method, including a Google redirect back here): once their calls have
  // loaded, new users go straight to New call and returning users to Home.
  const landed = useRef(false);
  useEffect(() => {
    if (!user || !takesLoaded || landed.current) return;
    landed.current = true;
    // Google comes back without our query string if Privy drops it, so fall back to the held one.
    const held = takeHeldNext();
    goToLanding(landingPath(takes.length > 0, goingTo ?? held));
  }, [user, takesLoaded, takes.length, goingTo]);
  if (user) return <View style={s.bg} />;
  // Desktop opens straight into the app; signing in happens at /join when it's needed.
  if (desktop && path !== '/join') return <Redirect href="/discover" />;

  const go = (m: SignInMethod) => {
    // Web: real accounts through Privy. Native: the mock until Privy's Expo SDK is set up.
    if (auth.real) {
      if (m === 'email') router.push(goingTo ? `/sign-in?next=${encodeURIComponent(goingTo)}` : '/sign-in');
      else {
        holdNext(goingTo);
        auth.oauth(m).catch(() => {});
      }
      return;
    }
    signIn(m);
  };

  const buttons = (
    <>
      {/* Apple sign-in needs Apple developer credentials in Privy; web offers Google and email for now. */}
      {!auth.real && <Button variant="light" label="Continue with Apple" icon="apple" onPress={() => go('apple')} />}
      <Button variant={auth.real ? 'light' : 'glass'} label="Continue with Google" icon="google" onPress={() => go('google')} />
      <Pressable onPress={() => go('email')} style={({ pressed }) => [s.emailLink, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel="Continue with email">
        <Text style={s.email}>Use email instead</Text>
      </Pressable>
      {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={s.error}>{auth.error}</Text> : null}
    </>
  );

  if (desktop) {
    return (
      <View style={s.bg}>
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
          <Image source={require('../../assets/welcome-bg.jpg')} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
        </View>
        <StatusBar style="light" />
        {/* Desktop skips the welcome slides: just sign in. */}
        <View style={d.wrap}>
          <View style={{ alignSelf: 'center' }}>
            <Wordmark size={24} color={ON_DARK.ink} markColor={colors.brandBright} />
          </View>
          <View style={d.card}>
            {buttons}
          </View>
          <View style={s.note}>
            <Icon name="shield" size={13} color={ON_DARK.faint} />
            <Text style={s.noteText}>Practice money · live prices</Text>
          </View>
          <Pressable onPress={() => router.replace('/discover')} accessibilityRole="link" style={({ pressed }) => [s.emailLink, pressed && { opacity: 0.6 }]}>
            <Text style={s.email}>Keep browsing</Text>
          </Pressable>
        </View>
      </View>
    );
  }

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

        {buttons}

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

// Desktop: a centered sign-in card, matching the sign-in page.
const d = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.xl },
  card: {
    width: '100%',
    maxWidth: 400,
    gap: space.sm,
    padding: space.xl,
    paddingBottom: space.md,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backdropFilter: 'blur(24px)',
  } as object,
});
