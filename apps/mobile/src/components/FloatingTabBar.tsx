import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { glassData, glassStyle, useReduceTransparency } from './Glass';
import { colors, fonts } from '@/lib/theme';
import type { TabItem } from './LiquidTabBar';
import { emitTabReselect } from '@/lib/tabReselect';

const WEB = Platform.OS === 'web';
const GAP = 2;
const PAD = 6;

/**
 * A liquid-glass pill of words (Home · Explore · Activity · You) floating above the content,
 * with a separate round button for a new call. No tab icons: the section names are the
 * navigation. A glass lens sits under the current word and glides to the next one, taking its
 * width. Content scrolling under the bar fades into the page colour.
 */
export function FloatingTabBar({ tabs, active, onPress, action }: { tabs: TabItem[]; active: string; onPress: (name: string) => void; action: { label: string; onPress: () => void } }) {
  const insets = useSafeAreaInsets();
  const solid = useReduceTransparency();
  const index = Math.max(0, tabs.findIndex((t) => t.name === active));
  // Each word's slot, measured: the lens moves to its x and takes its width.
  const [slots, setSlots] = useState<{ x: number; w: number }[]>([]);
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const slot = slots[index];
  useEffect(() => {
    if (!slot) return;
    if (!placed.current) {
      // First layout: put the lens in place without a glide.
      x.setValue(slot.x);
      w.setValue(slot.w);
      placed.current = true;
      return;
    }
    // No bounce: a 260 ms ease-out that never passes its target (so never past the bar's edge).
    const ease = { duration: 260, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false };
    Animated.parallel([Animated.timing(x, { toValue: slot.x, ...ease }), Animated.timing(w, { toValue: slot.w, ...ease })]).start();
  }, [slot?.x, slot?.w, x, w]);
  const measure = (i: number) => (e: LayoutChangeEvent) => {
    const { x: lx, width } = e.nativeEvent.layout;
    setSlots((prev) => {
      if (prev[i] && prev[i].x === lx && prev[i].w === width) return prev;
      const next = [...prev];
      next[i] = { x: lx, w: width };
      return next;
    });
  };
  const bottom = Math.max(insets.bottom, 12) + 8;
  return (
    <>
      {/* Apple's scroll-edge effect: content dissolves into the page colour under the bar. */}
      {WEB && !solid && (
        <View pointerEvents="none" style={[s.edge, { height: 110 + insets.bottom, backgroundImage: `linear-gradient(180deg, transparent, color-mix(in srgb, ${colors.bg} 70%, transparent))` } as object]} />
      )}
      <View pointerEvents="box-none" style={[s.wrap, { bottom }]}>
        <View {...glassData('bar', solid)} style={[s.pill, glassStyle('bar', solid)]} accessibilityRole="tablist">
          {slot ? <Animated.View pointerEvents="none" style={[s.lens, { left: x, width: w }]} /> : null}
          {tabs.map((t, i) => {
            const on = t.name === active;
            return (
              <Pressable
                key={t.name}
                onLayout={measure(i)}
                onPress={() => (on ? emitTabReselect() : onPress(t.name))}
                accessibilityRole="tab"
                accessibilityLabel={t.badge ? `${t.label}, ${t.badge} new` : t.label}
                accessibilityState={{ selected: on }}
                aria-selected={on}
                style={s.tab}
              >
                {({ pressed }) => (
                  <View style={[s.inner, pressed && { transform: [{ scale: 0.94 }] }]} {...({ dataSet: { tabIcon: '1' } } as object)}>
                    <Text style={[s.word, { color: on ? colors.ink : colors.muted }]} numberOfLines={1}>{t.word ?? t.label}</Text>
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
  lens: { position: 'absolute', top: 6, height: 44, borderRadius: 22, backgroundColor: colors.glassLens, boxShadow: colors.glassLensShadow } as object,
  tab: { height: 44, paddingHorizontal: 12, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  inner: { flexDirection: 'row', alignItems: 'flex-start' },
  word: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, letterSpacing: -0.1 },
  dot: { width: 6, height: 6, borderRadius: 3, marginLeft: 3, marginTop: 1, backgroundColor: colors.accent },
  new: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', boxShadow: colors.shadowAction },
});
