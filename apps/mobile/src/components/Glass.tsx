import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/lib/theme';

/**
 * Liquid Glass, Foresia's take: the controls layer (tab bar, top-bar buttons,
 * bottom action bar, secondary buttons) floats over content as translucent glass.
 * Content (cards, lists) stays solid, as Apple's guidelines ask.
 *
 * Web: real backdrop blur + saturation, a bright rim and a top sheen.
 * Native: the same look with a frosted fill (no blur) until expo-glass-effect is
 * installed; then swap the View for its GlassView (glassEffectStyle 'regular').
 * Reduce Transparency: solid surfaces, no see-through.
 */


export function useReduceTransparency() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled?.().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', setReduce);
    return () => sub?.remove?.();
  }, []);
  return reduce;
}

/**
 * Surface style for controls and bars. Paper & ink: no glass. Bars are the
 * page colour with a hairline edge; small controls are white with a hairline.
 * Name and signature kept so existing callers restyle in one place.
 */
export function glassStyle(kind: 'bar' | 'thin' = 'bar', _solid = false): ViewStyle {
  return kind === 'bar'
    ? { backgroundColor: colors.bg, borderWidth: 0, borderTopWidth: 1, borderColor: colors.line }
    : { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line };
}

/** A plain panel (was glass). */
export function Glass({ children, style, kind = 'bar', radius = 10 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; kind?: 'bar' | 'thin'; radius?: number }) {
  return <View style={[glassStyle(kind), { borderRadius: radius, overflow: 'hidden' }, style]}>{children}</View>;
}

/** Was the glass highlight; flat surfaces have none. */
export function Sheen() {
  return null;
}

/**
 * Soft brand-colour light behind light screens, so the glass has colour to bend.
 * Static (no motion) and low-contrast, so text on top stays easy to read.
 */
export function Backdrop() {
  // Plain warm off-white, no tint: the teal lives in the logo, links and controls.
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />;
}
