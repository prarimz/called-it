import type { ReactElement } from 'react';
import { Platform } from 'react-native';
import { Redirect, usePathname, type Href } from 'expo-router';
import { useStore } from '@/state/store';
import { useDesktop } from './layout';
import { isTab } from './landing';

/**
 * Private screens call this first. Signed out, it returns a redirect to the welcome screen
 * that remembers where they were going (`next`); signed in, null. /join is the welcome screen
 * on phones too, and unlike / it doesn't send desktop guests to Explore.
 * `desktopGuests`: desktop lets guests browse this screen without signing in.
 */
export function useRequireSignIn({ desktopGuests = false }: { desktopGuests?: boolean } = {}): ReactElement | null {
  const { user } = useStore();
  const desktop = useDesktop();
  const path = usePathname();
  if (user || (desktopGuests && desktop)) return null;
  // Web keeps the query (e.g. /take/share?id=…); native has no URL bar to come back to.
  const here = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname + window.location.search : path;
  // Tabs need no return trip (sign-in lands on Home anyway), and signing out from one mustn't send you back.
  if (isTab(path)) return <Redirect href="/join" />;
  return <Redirect href={`/join?next=${encodeURIComponent(here)}` as Href} />;
}
