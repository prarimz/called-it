import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { preloadAuth, useAuth } from '@/lib/auth';
import { useStore } from '@/state/store';
import { colors, fonts, radius, space } from '@/lib/theme';
import { useDesktop } from '@/lib/layout';
import { goToLanding, landingPath } from '@/lib/landing';
import { Wordmark } from '@/components/Brand';

// Same dark look as the welcome screen, so signing up is one continuous flow.
// Headings balance their lines on web; native ignores it.
const balance: TextStyle = Platform.OS === 'web' ? ({ textWrap: 'balance' } as TextStyle) : {};

const D = { ink: '#FFFFFF', sub: 'rgba(255,255,255,0.72)', faint: 'rgba(255,255,255,0.56)', line: 'rgba(255,255,255,0.18)', field: 'rgba(255,255,255,0.08)', error: '#FF8A7A' } as const;

/** Email sign-in: send a 6-digit code, then enter it. Real accounts via Privy on web. */
export default function SignIn() {
  const auth = useAuth();
  const { user, takes, takesLoaded } = useStore();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const [focused, setFocused] = useState(false);
  // Web: fetch the sign-in provider now if the sheet didn't already (deep link to /sign-in).
  useEffect(preloadAuth, []);

  // Once Privy signs them in and their calls have loaded: New call if they have none, else Home.
  const landed = useRef(false);
  useEffect(() => {
    if (!user || !takesLoaded || landed.current) return;
    landed.current = true;
    goToLanding(landingPath(next));
  }, [user, takesLoaded, takes.length, next]);

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  const send = async () => {
    setBusy(true);
    try {
      await auth.sendEmailCode(email.trim());
      setStep('code');
    } catch {
      // auth.error explains it
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    try {
      await auth.verifyEmailCode(code.trim());
    } catch {
      // auth.error explains it
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    if (step === 'code') {
      setCode('');
      setStep('email');
    } else router.back();
  };

  return (
    <View style={s.bg}>
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
        <Image source={require('../../assets/welcome-bg.jpg')} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
      </View>
      <StatusBar style="light" />

      {/* Desktop: a centered glass card with the wordmark above it. Phone: full screen. */}
      <View style={desktop ? s.deskWrap : { flex: 1 }}>
      {desktop && <View style={{ alignItems: 'center' }}><Wordmark size={24} color={D.ink} markColor={colors.brandBright} /></View>}
      <View style={desktop ? s.card : { flex: 1 }}>
      <View style={[s.body, desktop ? s.bodyDesk : { paddingTop: insets.top + space.md }]}>
        <Pressable onPress={back} hitSlop={8} accessibilityRole="button" accessibilityLabel={step === 'code' ? 'Change email' : 'Back'} style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.7 }]}>
          <Icon name="arrow-left" size={20} color={D.ink} />
        </Pressable>

        <View style={{ gap: space.sm, marginTop: space.xl }}>
          <Text style={[s.title, balance]} accessibilityRole="header">{step === 'email' ? 'Your email' : 'Check your email'}</Text>
          {step === 'email' ? (
            <Text style={s.sub}>We’ll send you a 6-digit code.</Text>
          ) : (
            <Text style={s.sub}>
              Sent to <Text style={s.subStrong}>{email.trim()}</Text>
            </Text>
          )}
        </View>

        {step === 'email' ? (
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={D.faint}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            returnKeyType="next"
            autoFocus
            onSubmitEditing={() => validEmail && send()}
            style={[s.input, focused && s.inputOn]}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel="Email"
          />
        ) : (
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            placeholderTextColor={D.faint}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            autoFocus
            onSubmitEditing={() => code.length === 6 && verify()}
            style={[s.input, s.code, focused && s.inputOn]}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel="6-digit code"
          />
        )}

        {step === 'code' ? (
          <Pressable
            onPress={send}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Resend code"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [s.link, (pressed || busy) && { opacity: 0.6 }]}
          >
            <Text style={s.linkText}>Resend code</Text>
          </Pressable>
        ) : null}

        {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={s.error}>{auth.error}</Text> : null}
      </View>

      <View style={[s.foot, desktop ? s.footDesk : { paddingBottom: insets.bottom + space.lg }]}>
        {step === 'email' ? (
          <Button variant="light" label={busy ? 'Sending…' : 'Send code'} disabled={!validEmail || busy || !auth.ready} onPress={send} />
        ) : (
          <Button variant="light" label={busy ? 'Checking…' : 'Sign in'} disabled={code.trim().length < 6 || busy} onPress={verify} />
        )}
      </View>
      </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#080C0B', overflow: 'hidden' },
  body: { flex: 1, paddingHorizontal: space.xl, gap: space.lg, width: '100%', maxWidth: 480, alignSelf: 'center' },
  foot: { paddingHorizontal: space.xl },
  deskWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.xl },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 28,
    paddingVertical: space.xl,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backdropFilter: 'blur(24px)',
  } as object,
  bodyDesk: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', maxWidth: undefined, paddingBottom: space.xl },
  footDesk: { paddingBottom: 0 },
  backBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' },
  title: { fontFamily: fonts.headingSemi, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: D.ink },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: D.sub },
  subStrong: { fontFamily: fonts.bodyMedium, color: D.ink },
  error: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: D.error },
  input: { fontFamily: fonts.body, fontSize: 18, color: D.ink, height: 54, borderRadius: radius.lg, borderWidth: 1, borderColor: D.line, backgroundColor: D.field, paddingHorizontal: space.lg },
  // Focus shows as a brighter teal border, drawn by the field itself. Padding drops by the extra
  // border pixel so the text doesn't shift when the field gains focus.
  inputOn: { borderColor: colors.brandBright, borderWidth: 2, paddingHorizontal: space.lg - 1 },
  code: { fontFamily: fonts.bodySemi, fontSize: 24, letterSpacing: 8, textAlign: 'center', fontVariant: ['tabular-nums'] },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: -space.sm },
  linkText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: D.ink },
});
