import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from '@expo-google-fonts/figtree';
import { StatusBar } from 'expo-status-bar';
import { StoreProvider } from '@/state/store';
import { AuthProvider } from '@/lib/auth';
import '@/lib/webStyles';
import { useThemeMode } from '@/lib/themeMode';
import { PhoneFrame } from '@/components/PhoneFrame';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  const [, theme] = useThemeMode();
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_700Bold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
  });
  // Hold the first frame until fonts are ready so text doesn't jump.
  // If loading fails, carry on with system fonts rather than a blank app.
  if (!fontsLoaded && !fontError) return null;

  return (
    <StoreProvider>
      <AuthProvider>
      <PhoneFrame>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        {/* Swipe back from anywhere on the screen (iOS), not just the edge. */}
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, gestureEnabled: true, fullScreenGestureEnabled: true }}>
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
  );
}
