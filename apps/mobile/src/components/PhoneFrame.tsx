import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { usePathname } from 'expo-router';
import { SideNav } from './SideNav';
import { PHONE_ONLY, useDesktop } from '@/lib/layout';
import { useWindowDimensions } from 'react-native';
import { colors } from '@/lib/theme';

// Welcome and sign-in are full-screen on every size; everything else gets the sidebar on desktop.
const NO_NAV = new Set(['/', '/sign-in', '/join']);

/**
 * The app's outer frame on web. Phones and tablets get the app edge to edge; desktop
 * gets a sidebar on the left and the page beside it (pages center their own content).
 * Native is untouched.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const desktop = useDesktop();
  const path = usePathname();
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web') return <>{children}</>;
  // Phone-only preview on a wide screen: the app in a phone-sized column, centred.
  if (PHONE_ONLY && width > 520) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#050908' }}>
        <View style={{ width: 400, height: '100%', maxHeight: 860, borderRadius: 40, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', boxShadow: '0 30px 80px rgba(0,0,0,0.5)' } as object}>{children}</View>
      </View>
    );
  }
  const nav = desktop && !NO_NAV.has(path);
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {nav && <SideNav />}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
