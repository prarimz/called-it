import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { usePathname } from 'expo-router';
import { SideNav } from './SideNav';
import { useStore } from '@/state/store';
import { useDesktop } from '@/lib/layout';
import { colors } from '@/lib/theme';

// Welcome and sign-in are full-screen on every size; everything else gets the sidebar on desktop.
const NO_NAV = new Set(['/', '/sign-in']);

/**
 * The app's outer frame on web. Phones and tablets get the app edge to edge; desktop
 * gets a sidebar on the left and the page beside it (pages center their own content).
 * Native is untouched.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const desktop = useDesktop();
  const path = usePathname();
  const { user } = useStore();
  if (Platform.OS !== 'web') return <>{children}</>;
  const nav = desktop && user && !NO_NAV.has(path);
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {nav && <SideNav />}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
