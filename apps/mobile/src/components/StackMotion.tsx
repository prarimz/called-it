import { useRef, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

/**
 * Web push / pop motion for the root stack (native gets the platform's own transitions).
 *
 * Web's stack shows only the top screen (the rest are display: none), and a CSS animation
 * replays whenever its element appears again. So each screen's wrapper carries its own
 * motion: "push" until it has once been covered, "pop" after that, since a covered screen
 * can only come back by the screens above it going away. The value flips in the same
 * render that hides the screen, so a visible screen never restarts its animation.
 * Keyframes live in lib/webStyles.web.ts.
 */
let booted = false;

export function StackScreenLayout({ children, navigation }: { children: ReactNode; navigation: { isFocused: () => boolean } }) {
  const covered = useRef(false);
  // The first screen of a visit doesn't slide: the whole app fades in once instead.
  const first = useRef(!booted);
  booted = true;
  if (!navigation.isFocused()) covered.current = true;
  if (Platform.OS !== 'web') return <>{children}</>;
  return <View style={{ flex: 1 }} {...({ dataSet: { stackScreen: covered.current ? 'pop' : first.current ? 'still' : 'push' } } as object)}>{children}</View>;
}
