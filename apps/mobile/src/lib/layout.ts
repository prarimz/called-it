import { Platform, useWindowDimensions } from 'react-native';

/** Web at this width and up gets the desktop layout: a sidebar instead of the bottom tab bar. */
export const DESKTOP_MIN = 1024;
/** How wide a page's content column gets. Lists and detail pages read best narrow; Explore uses the wide one for a grid. */
export const CONTENT_MAX = 720;
export const WIDE_MAX = 1120;
export const SIDEBAR_W = 248;

/** Preview builds for the team: the phone layout on every screen size (see PhoneFrame). */
export const PHONE_ONLY = process.env.EXPO_PUBLIC_PHONE_ONLY === '1';

export function useDesktop(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && !PHONE_ONLY && width >= DESKTOP_MIN;
}
