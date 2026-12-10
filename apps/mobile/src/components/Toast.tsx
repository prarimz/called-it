import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { colors, fonts, radius, space } from '@/lib/theme';

const NATIVE = Platform.OS !== 'web';

/**
 * A short confirmation that slides down 8px and fades in (200ms ease-out),
 * then fades out more softly (150ms). Keeps the last message on screen while
 * it leaves, so the exit doesn't flash empty.
 *
 * `tone`: "ok" confirms (check), "error" says something didn't work (red x),
 * "info" is a plain note with no icon.
 */
export type ToastTone = 'ok' | 'error' | 'info';

export function Toast({ message, tone = 'ok' }: { message: string | null; tone?: ToastTone }) {
  const [shown, setShown] = useState(message);
  const [shownTone, setShownTone] = useState(tone);
  const v = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (message) {
      setShown(message);
      setShownTone(tone);
      if (NATIVE) AccessibilityInfo.announceForAccessibility(message);
      Animated.timing(v, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(({ finished }) => {
        if (finished) setShown(null);
      });
    }
  }, [message, tone, v]);

  return (
    <Animated.View
      pointerEvents="none"
      role="status"
      accessibilityLiveRegion="polite"
      // Above the tab bar and footers, never over a header or the balance.
      style={[s.toast, { bottom: insets.bottom + 116, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
    >
      {shownTone === 'ok' && <Icon name="check" size={16} color={colors.accent} />}
      {shownTone === 'error' && (
        <View style={s.err}>
          <Icon name="x" size={11} color={colors.white} />
        </View>
      )}
      <Text style={s.text} numberOfLines={2}>{shown}</Text>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  toast: { position: 'absolute', left: space.lg, right: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.toast, borderWidth: 1, borderColor: colors.edge, borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 48, boxShadow: colors.shadowFloat },
  err: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.loss, alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.ink, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 19, flex: 1, fontVariant: ['tabular-nums'] },
});
