import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, PALETTES } from '@/lib/theme';
import { useThemeMode } from '@/lib/themeMode';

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
 * Surface style for controls and bars.
 * `bar`: liquid glass, for the floating tab bar and floating panels.
 * `edge`: the same material docked full-bleed to the bottom (footers), lit along its top.
 * `capsule`: thin glass for small controls in top bars (Watch).
 * `thin`: a raised solid surface with a faint edge.
 * Reduce Transparency (`solid`): the card colour, keeping the rim lights.
 * On web pair `bar` with {...glassData('bar')} for the light from above (a CSS layer).
 */
export function glassStyle(kind: 'bar' | 'edge' | 'capsule' | 'thin' = 'bar', solid = false): ViewStyle {
  if (kind === 'thin') return { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge };
  const shadow = kind === 'edge' ? colors.glassEdgeShadow : kind === 'capsule' ? colors.glassThinShadow : colors.glassShadow;
  if (!WEB) return { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.edge, boxShadow: colors.shadowFloat } as ViewStyle;
  if (solid) return { backgroundColor: colors.card, borderWidth: 0, boxShadow: shadow } as ViewStyle;
  const fill = kind === 'edge' ? { backgroundColor: colors.glassEdgeFill } : kind === 'capsule' ? { backgroundColor: colors.glassThinFill } : { backgroundImage: colors.glassFill };
  return {
    ...fill,
    borderWidth: 0,
    boxShadow: shadow,
    backdropFilter: colors.glassFilter,
    WebkitBackdropFilter: colors.glassFilter,
  } as unknown as ViewStyle;
}

/** A thin glass capsule for a small control in a top bar (Watch): h34, r17. */
export function capsuleStyle(): ViewStyle {
  return { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17, ...glassStyle('capsule') };
}

/** Web-only hook for the glass's light from above (lib/webStyles.web.ts). Empty when Reduce Transparency is on. */
export function glassData(kind: 'bar', solid = false): object {
  return WEB && !solid ? { dataSet: { glass: kind } } : {};
}

/** A plain raised panel. */
export function Glass({ children, style, kind = 'thin', radius = 18 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; kind?: 'bar' | 'thin'; radius?: number }) {
  return <View {...(kind === 'bar' ? glassData('bar') : {})} style={[glassStyle(kind), { borderRadius: radius, overflow: 'hidden' }, style]}>{children}</View>;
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
  const [, theme] = useThemeMode();
  const pal = PALETTES[theme];
  if (Platform.OS === 'web') {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, backgroundImage: colors.auroraWeb } as object]} />;
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Svg width="100%" height={720} style={{ position: 'absolute', top: 0, left: 0 }}>
        <Defs>
          <RadialGradient id="aur1" cx="10%" cy="-6%" rx="110%" ry="50%" fx="10%" fy="-6%">
            <Stop offset="0" stopColor={pal.aurora1} stopOpacity="0.55" />
            <Stop offset="1" stopColor={pal.aurora1} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="aur2" cx="100%" cy="0%" rx="80%" ry="40%" fx="100%" fy="0%">
            <Stop offset="0" stopColor={pal.aurora2} stopOpacity="0.35" />
            <Stop offset="1" stopColor={pal.aurora2} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="aur3" cx="100%" cy="62%" rx="70%" ry="32%" fx="100%" fy="62%">
            <Stop offset="0" stopColor={pal.aurora1} stopOpacity="0.22" />
            <Stop offset="1" stopColor={pal.aurora1} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        
        <Rect x="0" y="0" width="100%" height="720" fill="url(#aur1)" />
        <Rect x="0" y="0" width="100%" height="720" fill="url(#aur2)" />
        <Rect x="0" y="0" width="100%" height="720" fill="url(#aur3)" />
      </Svg>
    </View>
  );
}
