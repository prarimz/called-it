import { Platform } from 'react-native';

/**
 * Sample content (trending calls, makers' records, believe %, backers, agent events).
 * On for investor demos, off in the real app so nothing shows that didn't happen.
 * EXPO_PUBLIC_DEMO_CONTENT wins when set; otherwise web follows EXPO_PUBLIC_DEMO_AUTH and
 * native stays on, because native sign-in is still mock-only.
 */
const flag = process.env.EXPO_PUBLIC_DEMO_CONTENT;
export const DEMO_CONTENT: boolean =
  flag ? flag === '1' : Platform.OS === 'web' ? process.env.EXPO_PUBLIC_DEMO_AUTH === '1' : true;
