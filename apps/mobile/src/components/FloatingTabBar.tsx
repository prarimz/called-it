import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { glassData, glassStyle, useReduceTransparency } from './Glass';
import { colors } from '@/lib/theme';
import type { TabItem } from './LiquidTabBar';
import { emitTabReselect } from '@/lib/tabReselect';

const WEB = Platform.OS === 'web';
const TAB_W = 56;
const GAP = 2;
const PAD = 6;

/**
 * A liquid-glass pill of icons floating above the content, with a separate round button
 * for a new call. A glass lens sits under the current tab and slides between tabs; the
 * current icon is filled. Content scrolling under the bar fades into the page colour.
 */
export function FloatingTabBar({ tabs, active, onPress, action }: { tabs: TabItem[]; active: string; onPress: (name: string) => void; action: { label: string; onPress: () => void } }) {
  const insets = useSafeAreaInsets();
  const solid = useReduceTransparency();
  const index = Math.max(0, tabs.findIndex((t) => t.name === active));
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    // No bounce: a 260 ms ease-out that never passes its target (so never past the bar's edge).
    Animated.timing(x, { toValue: index, duration: 260, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: !WEB }).start();
  }, [index, x]);
  const bottom = Math.max(insets.bottom, 12) + 8;
  return (
    <>
      {/* Apple's scroll-edge effect: content dissolves into the page colour under the bar. */}
      {WEB && !solid && (
        <View pointerEvents="none" style={[s.edge, { height: 110 + insets.bottom, backgroundImage: `linear-gradient(180deg, transparent, color-mix(in srgb, ${colors.bg} 70%, transparent))` } as object]} />
      )}
      <View pointerEvents="box-none" style={[s.wrap, { bottom }]}>
        <View {...glassData('bar', solid)} style={[s.pill, glassStyle('bar', solid)]} accessibilityRole="tablist">
          <Animated.View
            pointerEvents="none"
            style={[s.lens, { transform: [{ translateX: x.interpolate({ inputRange: [0, Math.max(1, tabs.length - 1)], outputRange: [0, Math.max(1, tabs.length - 1) * (TAB_W + GAP)], extrapolate: 'clamp' }) }] }]}
          />
          {tabs.map((t) => {
            const on = t.name === active;
            return (
              <Pressable
                key={t.name}
                onPress={() => (on ? emitTabReselect() : onPress(t.name))}
                accessibilityRole="tab"
                accessibilityLabel={t.badge ? `${t.label}, ${t.badge} new` : t.label}
                accessibilityState={{ selected: on }}
                aria-selected={on}
                style={s.tab}
              >
                {({ pressed }) => (
                  <View style={[s.icon, pressed && { transform: [{ scale: 0.9 }] }]} {...({ dataSet: { tabIcon: '1' } } as object)}>
                    <Icon name={t.icon} size={22} color={on ? colors.accent : colors.muted} weight={on ? 'fill' : 'regular'} />
                    {t.badge ? <View style={s.dot} /> : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} style={({ pressed }) => [s.new, pressed && { transform: [{ scale: 0.94 }] }]}>
          <Icon name="plus" size={22} color={colors.onPrimary} strokeWidth={2.2} />
        </Pressable>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  wrap: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  pill: { height: 56, paddingHorizontal: PAD, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: GAP },
  lens: { position: 'absolute', left: PAD, top: 6, width: TAB_W, height: 44, borderRadius: 22, backgroundColor: colors.glassLens, boxShadow: colors.glassLensShadow } as object,
  tab: { width: TAB_W, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  icon: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -1, right: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.glassRing },
  new: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', boxShadow: colors.shadowAction },
});
