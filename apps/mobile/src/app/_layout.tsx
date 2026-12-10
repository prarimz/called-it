import '@/lib/devConsole';
import { Stack, usePathname } from 'expo-router';
import { Component, useEffect, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { installErrorReporting, reportError, track } from '@/lib/telemetry';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from '@expo-google-fonts/figtree';
import { StatusBar } from 'expo-status-bar';
import { StoreProvider } from '@/state/store';
import { AuthProvider } from '@/lib/auth';
import '@/lib/webStyles';
import { useThemeMode } from '@/lib/themeMode';
import { PhoneFrame } from '@/components/PhoneFrame';
import { StackScreenLayout } from '@/components/StackMotion';
import { colors, type } from '@/lib/theme';

installErrorReporting();

/** Counts screen views (route only, ids stripped on the server). */
function ScreenTracker() {
  const path = usePathname();
  useEffect(() => {
    track('screen', path);
  }, [path]);
  return null;
}

/** If a screen crashes, report it and offer a reload instead of a blank page. */
class CrashGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: unknown) {
    reportError(error);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: colors.bg }}>
        <Text style={type.h2}>Something went wrong</Text>
        <Pressable
          onPress={() => {
            if (typeof window !== 'undefined' && window.location) window.location.reload();
            else this.setState({ broken: false });
          }}
          accessibilityRole="button"
          style={{ paddingHorizontal: 20, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}
        >
          <Text style={[type.h3, { color: colors.onPrimary }]}>Reload</Text>
        </Pressable>
      </View>
    );
  }
}

/** Fade out index.html's loading mark from wherever it is (it may never have shown), after the app has painted. */
function hideBootMark() {
  const el = typeof document !== 'undefined' ? document.getElementById('boot') : null;
  if (!el) return;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const o = getComputedStyle(el).opacity;
    el.style.animation = 'none';
    el.style.opacity = o;
    void el.offsetWidth;
    el.style.transition = 'opacity 150ms ease-out';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 200);
  }));
}

export default function RootLayout() {
  const [, theme] = useThemeMode();
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_700Bold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
  });
  const ready = fontsLoaded || !!fontError;
  // Web: the loading mark in index.html stays until the app's first real frame, then fades out.
  useEffect(() => {
    if (ready && Platform.OS === 'web') hideBootMark();
  }, [ready]);
  // Hold the first frame until fonts are ready so text doesn't jump.
  // If loading fails, carry on with system fonts rather than a blank app.
  if (!ready) return null;

  return (
    <CrashGuard>
    {/* Web: the app fades in over the page colour once fonts are ready (see public/index.html). */}
    <View style={{ flex: 1 }} {...(Platform.OS === 'web' ? { dataSet: { appIn: '1' } } : {})}>
    <StoreProvider>
      <AuthProvider>
      <ScreenTracker />
      <PhoneFrame>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        {/* Swipe back from anywhere on the screen (iOS), not just the edge. */}
        <Stack screenLayout={({ children, navigation }) => <StackScreenLayout navigation={navigation}>{children}</StackScreenLayout>} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, gestureEnabled: true, fullScreenGestureEnabled: true }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="add-money" />
          <Stack.Screen name="take/new" />
          <Stack.Screen name="take/portfolio" />
          <Stack.Screen name="take/autopilot" />
          <Stack.Screen name="take/[id]" />
        </Stack>
      </PhoneFrame>
      </AuthProvider>
    </StoreProvider>
    </View>
    </CrashGuard>
  );
}
