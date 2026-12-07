import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text } from 'react-native';
import { Icon } from './Icon';
import { colors, fonts, space } from '@/lib/theme';

const NATIVE = Platform.OS !== 'web';

/**
 * A short confirmation that slides down 8px and fades in (200ms ease-out),
 * then fades out more softly (150ms). Keeps the last message on screen while
 * it leaves, so the exit doesn't flash empty.
 */
export function Toast({ message }: { message: string | null }) {
  const [shown, setShown] = useState(message);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (message) {
      setShown(message);
      Animated.timing(v, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(({ finished }) => {
        if (finished) setShown(null);
      });
    }
  }, [message, v]);

  if (!shown) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[s.toast, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }]}
    >
      <Icon name="check" size={16} color={colors.white} />
      <Text style={s.text}>{shown}</Text>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  toast: { position: 'absolute', left: space.lg, right: space.lg, top: space.xl + 20, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.ink, borderRadius: 12, padding: space.md + 2, boxShadow: '0 8px 24px rgba(0,0,0,0.18)' },
  text: { color: colors.white, fontFamily: fonts.bodySemi, fontSize: 14, flex: 1 },
});
