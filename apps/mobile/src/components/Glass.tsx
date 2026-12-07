import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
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

const WEB = Platform.OS === 'web';

/**
 * Surface style for controls and bars. `bar`: frosted, for floating bars and
 * sheets. `thin`: a raised surface with a faint edge, for small controls.
 */
export function glassStyle(kind: 'bar' | 'thin' = 'bar', solid = false): ViewStyle {
  if (kind === 'thin' || solid) return { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge };
  return {
    backgroundColor: WEB ? 'rgba(20,30,26,0.78)' : 'rgba(20,30,26,0.96)',
    borderWidth: 1,
    borderColor: colors.edge,
    boxShadow: '0 14px 34px rgba(0,0,0,0.45)',
    ...(WEB ? ({ backdropFilter: 'blur(20px) saturate(140%)', WebkitBackdropFilter: 'blur(20px) saturate(140%)' } as ViewStyle) : null),
  } as ViewStyle;
}

/** A plain raised panel. */
export function Glass({ children, style, kind = 'thin', radius = 18 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; kind?: 'bar' | 'thin'; radius?: number }) {
  return <View style={[glassStyle(kind), { borderRadius: radius, overflow: 'hidden' }, style]}>{children}</View>;
}

/** Was the glass highlight; kept so callers compile. */
export function Sheen() {
  return null;
}

/**
 * The page colour with a soft aurora of the logo green across the top, so every
 * screen opens lit from above. Static and low-contrast; text stays easy to read.
 */
export function Backdrop() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Svg width="100%" height={420} style={{ position: 'absolute', top: 0, left: 0 }}>
        <Defs>
          <RadialGradient id="aur1" cx="10%" cy="-10%" rx="110%" ry="85%" fx="10%" fy="-10%">
            <Stop offset="0" stopColor="#206E5C" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#206E5C" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="aur2" cx="100%" cy="0%" rx="80%" ry="70%" fx="100%" fy="0%">
            <Stop offset="0" stopColor="#466E3C" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#466E3C" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="420" fill="url(#aur1)" />
        <Rect x="0" y="0" width="100%" height="420" fill="url(#aur2)" />
      </Svg>
    </View>
  );
}
