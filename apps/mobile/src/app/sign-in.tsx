import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Screen, TopBar } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/state/store';
import { colors, fonts, space, type } from '@/lib/theme';

/** Email sign-in: send a 6-digit code, then enter it. Real accounts via Privy on web. */
export default function SignIn() {
  const auth = useAuth();
  const { user } = useStore();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);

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

  return (
    <Screen
      footer={
        step === 'email' ? (
          <Button label={busy ? 'Sending…' : 'Send code'} disabled={!validEmail || busy || !auth.ready} onPress={send} />
        ) : (
          <Button label={busy ? 'Checking…' : 'Sign in'} disabled={code.trim().length < 6 || busy} onPress={verify} />
        )
      }
    >
      <TopBar onBack={() => (step === 'code' ? setStep('email') : router.back())} />

      <View style={{ gap: space.sm }}>
        <Text style={type.h1} accessibilityRole="header">{step === 'email' ? 'Your email' : 'Check your email'}</Text>
        <Text style={type.small}>
          {step === 'email' ? 'We’ll send you a 6-digit code. No password needed.' : `Enter the code we sent to ${email.trim()}.`}
        </Text>
      </View>

      {step === 'email' ? (
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          autoFocus
          onSubmitEditing={() => validEmail && send()}
          style={s.input}
          accessibilityLabel="Email"
        />
      ) : (
        <TextInput
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          placeholder="123456"
          placeholderTextColor={colors.muted}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          autoFocus
          onSubmitEditing={() => code.length === 6 && verify()}
          style={[s.input, s.code]}
          accessibilityLabel="6-digit code"
        />
      )}

      {auth.error ? <Text role="alert" accessibilityLiveRegion="assertive" style={[type.small, { color: colors.loss }]}>{auth.error}</Text> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  input: { fontFamily: fonts.body, fontSize: 18, color: colors.ink, height: 54, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 16 },
  code: { fontFamily: fonts.bodySemi, fontSize: 24, letterSpacing: 8, textAlign: 'center' },
});
