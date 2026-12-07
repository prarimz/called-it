import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, goBack } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/state/store';
import { fonts, space } from '@/lib/theme';

// Same dark look as the welcome screen, so signing up is one continuous flow.
const D = { ink: '#FFFFFF', sub: 'rgba(255,255,255,0.72)', faint: 'rgba(255,255,255,0.5)', line: 'rgba(255,255,255,0.18)', field: 'rgba(255,255,255,0.08)', error: '#FF8A7A' } as const;

/** Email sign-in: send a 6-digit code, then enter it. Real accounts via Privy on web. */
export default function SignIn() {
  const auth = useAuth();
  const { user } = useStore();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);

  // Once Privy signs them in and the store has the user, carry on to funding.
  useEffect(() => {
    if (user) router.replace('/add-money?next=take');
  }, [user]);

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

  const back = () => (step === 'code' ? setStep('email') : router.back());

  return (
    <View style={s.bg}>
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
        <Image source={require('../../assets/welcome-bg.jpg')} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
      </View>
      <StatusBar style="light" />

      <View style={[s.body, { paddingTop: insets.top + space.md }]}>
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.7 }]}>
          <Icon name="arrow-left" size={20} color={D.ink} />
        </Pressable>

        <View style={{ gap: space.sm, marginTop: space.xl }}>
          <Text style={s.title} accessibilityRole="header">{step === 'email' ? 'Your email' : 'Check your email'}</Text>
          <Text style={s.sub}>
            {step === 'email' ? 'We’ll send you a 6-digit code. No password needed.' : `Enter the code we sent to ${email.trim()}.`}
          </Text>
        </View>

        {step === 'email' ? (
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={D.faint}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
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
            placeholder="123456"
            placeholderTextColor={D.faint}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            autoFocus
            onSubmitEditing={() => code.length === 6 && verify()}
            style={[s.input, s.code, focused && s.inputOn]}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel="6-digit code"
          />
        )}

        {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={s.error}>{auth.error}</Text> : null}
      </View>

      <View style={[s.foot, { paddingBottom: insets.bottom + space.lg }]}>
        {step === 'email' ? (
          <Button variant="light" label={busy ? 'Sending…' : 'Send code'} disabled={!validEmail || busy || !auth.ready} onPress={send} />
        ) : (
          <Button variant="light" label={busy ? 'Checking…' : 'Sign in'} disabled={code.trim().length < 6 || busy} onPress={verify} />
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#080C0B', overflow: 'hidden' },
  body: { flex: 1, paddingHorizontal: space.xl, gap: space.lg },
  foot: { paddingHorizontal: space.xl },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' },
  title: { fontFamily: fonts.headingSemi, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: D.ink },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: D.sub },
  error: { fontFamily: fonts.body, fontSize: 13, color: D.error },
  input: { fontFamily: fonts.body, fontSize: 18, color: D.ink, height: 54, borderRadius: 12, borderWidth: 1, borderColor: D.line, backgroundColor: D.field, paddingHorizontal: 16 },
  // Focus shows as a brighter teal border, drawn by the field itself.
  inputOn: { borderColor: '#1AAA96', borderWidth: 2 },
  code: { fontFamily: fonts.bodySemi, fontSize: 24, letterSpacing: 8, textAlign: 'center' },
});
