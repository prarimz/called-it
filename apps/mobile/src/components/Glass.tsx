import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, isDark } from '@/lib/theme';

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

const WEB = Platform.OS === 'web';

export function useReduceTransparency() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled?.().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', setReduce);
    return () => sub?.remove?.();
  }, []);
  return reduce;
}

/** Glass surface style. `thin` is for small controls (buttons), `bar` for bars. */
export function glassStyle(kind: 'bar' | 'thin' = 'bar', solid = false): ViewStyle {
  if (solid) {
    return { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line };
  }
  const blur = kind === 'bar' ? 'blur(24px) saturate(180%)' : 'blur(14px) saturate(170%)';
  if (isDark) {
    // Dark glass: a smoky tint, a faint light rim, deeper shadow.
    return {
      backgroundColor: WEB ? (kind === 'bar' ? 'rgba(28,30,32,0.62)' : 'rgba(34,36,38,0.7)') : 'rgba(28,30,32,0.92)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.08)',
      boxShadow: kind === 'bar' ? '0 12px 32px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)' : '0 4px 14px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)',
      ...(WEB ? ({ backdropFilter: blur, WebkitBackdropFilter: blur } as ViewStyle) : null),
    } as ViewStyle;
  }
  return {
    backgroundColor: WEB ? (kind === 'bar' ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.6)') : 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.8)',
    boxShadow:
      kind === 'bar'
        ? '0 12px 32px rgba(8,60,56,0.14), 0 1px 2px rgba(14,14,16,0.06), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 1px rgba(8,60,56,0.05)'
        : '0 4px 14px rgba(8,60,56,0.10), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 1px rgba(8,60,56,0.05)',
    ...(WEB ? ({ backdropFilter: blur, WebkitBackdropFilter: blur } as ViewStyle) : null),
  } as ViewStyle;
}

/** A glass panel with the light-catching sheen across its top half. */
export function Glass({ children, style, kind = 'bar', radius = 24 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; kind?: 'bar' | 'thin'; radius?: number }) {
  const solid = useReduceTransparency();
  return (
    <View style={[glassStyle(kind, solid), { borderRadius: radius, overflow: 'hidden' }, style]}>
      {!solid && <Sheen />}
      {children}
    </View>
  );
}

/** Top-down highlight that makes glass read as curved, not flat. */
export function Sheen() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={isDark ? 0.06 : 0.55} />
            <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={isDark ? 0.01 : 0.08} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sheen)" />
      </Svg>
    </View>
  );
}

/**
 * Soft brand-colour light behind light screens, so the glass has colour to bend.
 * Static (no motion) and low-contrast, so text on top stays easy to read.
 */
export function Backdrop() {
  // Plain warm off-white, no tint: the teal lives in the logo, links and controls.
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />;
}
