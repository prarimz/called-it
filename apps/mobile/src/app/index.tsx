import { useEffect, useRef, useState } from 'react';
import { Redirect, router, useLocalSearchParams, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SheetFrame, SheetMark } from '@/components/Sheet';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { WelcomeSlides } from '@/components/WelcomeSlides';
import { Wordmark } from '@/components/Brand';
import { useDesktop } from '@/lib/layout';
import { useStore, type SignInMethod } from '@/state/store';
import { preloadAuth, useAuth } from '@/lib/auth';
import { captureRef } from '@/lib/referrals';
import { goToLanding, holdNext, landingPath, safeNext, takeHeldNext } from '@/lib/landing';
import { colors, fonts, space } from '@/lib/theme';

// Text on the dark welcome background (see mockups/foresia/welcome_bg.py).
const ON_DARK = { ink: colors.ink, sub: colors.muted, faint: colors.faint, error: colors.loss } as const;

export default function Welcome() {
  const { user, signIn, takes, takesLoaded } = useStore();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  // Which way in: Log in opens your account, Get started opens a new one.
  const [sheet, setSheet] = useState<false | 'login' | 'new'>(false);
  const path = usePathname();
  // Invite links land here as /?ref=<handle>; keep it until after sign-in.
  const { ref, next } = useLocalSearchParams<{ ref?: string; next?: string }>();
  // Where a signed-out visitor was headed (see useRequireSignIn); ignored unless it's an in-app path.
  const goingTo = safeNext(next);
  useEffect(() => captureRef(ref), [ref]);
  // Web: fetch the sign-in provider once its buttons show (sheet, or desktop /join), not with the first load.
  const signInShown = sheet !== false || (desktop && path === '/join');
  useEffect(() => {
    if (signInShown) preloadAuth();
  }, [signInShown]);
  // Signed in (any method, including a Google redirect back here): once their calls have
  // loaded, new users go straight to New call and returning users to Home.
  const landed = useRef(false);
  useEffect(() => {
    if (!user || !takesLoaded || landed.current) return;
    landed.current = true;
    // Google comes back without our query string if Privy drops it, so fall back to the held one.
    const held = takeHeldNext();
    goToLanding(landingPath(goingTo ?? held));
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
    signIn(m, undefined, { fresh: sheet === 'new' });
  };

  const buttons = (
    <>
      {/* Apple sign-in needs Apple developer credentials in Privy; web offers Google and email for now. */}
      {!auth.real && <Button variant="apple" label="Continue with Apple" icon="apple" onPress={() => go('apple')} />}
      <Button variant="secondary" label="Continue with Google" icon="google" onPress={() => go('google')} />
      <Button variant="secondary" label="Continue with email" onPress={() => go('email')} accessibilityLabel="Continue with email" />
      {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={s.error}>{auth.error}</Text> : null}
    </>
  );

  if (desktop) {
    return (
      <View style={s.bg}>
        <StatusBar style="light" />
        {/* Desktop skips the welcome slides: just sign in. */}
        <View style={d.wrap}>
          <View style={{ alignSelf: 'center' }}>
            <Wordmark size={24} color={ON_DARK.ink} markColor={colors.brand} />
          </View>
          <View style={d.card}>
            {buttons}
          </View>
          <View style={s.note}>
            <Icon name="shield" size={13} color={ON_DARK.faint} />
            <Text style={s.noteText}>Real assets · live prices</Text>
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
      <StatusBar style="light" />

      {/* Swipeable intro: the brand first, then the product in three pictures. */}
      <View style={s.column}>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <WelcomeSlides />
      </View>

      <View style={[s.bottom, { paddingBottom: insets.bottom + space.lg }]}>
        <Button variant="secondary" label="Log in" onPress={() => setSheet('login')} style={{ paddingHorizontal: space.xl }} />
        <Button variant="primary" label="Get started" onPress={() => setSheet('new')} style={{ flex: 1 }} />
      </View>
      </View>

      {/* Sign-in options in a sheet over the intro. */}
      <SheetFrame visible={sheet !== false} onClose={() => setSheet(false)} style={[s.sheet, { paddingBottom: insets.bottom + space.xl }]} label={sheet === 'login' ? 'Log in' : 'Get started'}>
        <View style={s.grab} />
        <SheetMark />
        <Text style={s.sheetTitle}>{sheet === 'login' ? 'Welcome back' : 'Welcome to Foresia'}</Text>
        <Text style={s.sheetSub}>{sheet === 'login' ? 'Log in to pick up where you left off.' : 'Sign in to make your first call. It takes a few seconds.'}</Text>
        <View style={{ gap: space.sm }}>{buttons}</View>
        <Text style={s.legal}>By continuing you agree to the Terms and Privacy Policy.</Text>
      </SheetFrame>
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  // Phone-width column, centered on big screens over the full-bleed background.
  column: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  bottom: { flexDirection: 'row', paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm },
  sheet: { position: 'absolute', left: 8, right: 8, bottom: 8, borderRadius: 32, backgroundColor: colors.card, boxShadow: colors.shadowSheet, paddingHorizontal: space.xl, paddingTop: space.md, maxWidth: 480, alignSelf: 'center' },
  grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, alignSelf: 'center', marginBottom: space.lg },
  sheetTitle: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink },
  sheetSub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.muted, marginTop: 6, marginBottom: space.xl },
  legal: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.faint, textAlign: 'center', marginTop: space.lg },
  emailLink: { alignItems: 'center', justifyContent: 'center', height: 44 },
  email: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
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
