import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './Icon';
import { colors, fonts, oneLine } from '@/lib/theme';
import { Sheen, glassStyle, useReduceTransparency } from './Glass';

export interface TabItem {
  name: string;
  label: string;
  /** The word shown in the tab bar, when it differs from the label ("You" for Profile). */
  word?: string;
  icon: IconName;
  /** Unread count shown as a dot on the icon (Activity). */
  badge?: number;
}

const PAD = 5;
const HEIGHT = 62;
const NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Floating glass tab bar: a frosted pill of equal items with New call in the
 * middle (styled like a tab), and a lens that slides between tabs with a little stretch.
 * Web gets real backdrop blur; native gets a frosted fill until we add a
 * native glass module (needs approval: expo-glass-effect).
 */
export function LiquidTabBar({ tabs, active, onPress, action }: { tabs: TabItem[]; active: string; onPress: (name: string) => void; action: { label: string; onPress: () => void } }) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);

  // Equal slots with New call in the middle, styled like a tab.
  const mid = Math.ceil(tabs.length / 2);
  const slots: (TabItem | 'action')[] = [...tabs.slice(0, mid), 'action', ...tabs.slice(mid)];
  const slotW = width > 0 ? (width - PAD * 2) / slots.length : 0;
  const index = Math.max(0, slots.findIndex((t) => t !== 'action' && t.name === active));

  const x = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  const placed = useRef(false);
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce);
    return () => sub?.remove?.();
  }, []);

  useEffect(() => {
    if (!slotW) return;
    const to = index * slotW;
    if (!placed.current || reduce) {
      x.setValue(to);
      placed.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: to, damping: 16, stiffness: 190, mass: 0.9, useNativeDriver: NATIVE_DRIVER }),
      Animated.sequence([
        Animated.timing(stretch, { toValue: 1.22, duration: 110, useNativeDriver: NATIVE_DRIVER }),
        Animated.spring(stretch, { toValue: 1, damping: 9, stiffness: 220, useNativeDriver: NATIVE_DRIVER }),
      ]),
    ]).start();
  }, [index, slotW, x, stretch, reduce]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const solid = useReduceTransparency();

  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 14) }]}>
      <View style={[s.pill, glassStyle('bar', solid)]} onLayout={onLayout} accessibilityRole="tablist">
        {!solid && (
          <View pointerEvents="none" style={s.lensTrack}>
            <Sheen />
          </View>
        )}
        {slotW > 0 && (
          // Only the lens is clipped, so its stretch stays inside the pill.
          <View pointerEvents="none" style={s.lensTrack}>
            <Animated.View style={[s.lens, lensGlass, { width: slotW, transform: [{ translateX: x }, { scaleX: stretch }] }]} />
          </View>
        )}
        {slots.map((t) => {
          if (t === 'action') {
            return (
              <Pressable
                key="action"
                onPress={action.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${action.label} call`}
                style={({ pressed }) => [s.item, pressed && s.pressed]}
              >
                <Icon name="plus-circle" size={22} color={colors.muted} weight="regular" />
                <Text style={[s.label, oneLine]} numberOfLines={1}>{action.label}</Text>
              </Pressable>
            );
          }
          const on = t.name === active;
          return (
            <Pressable
              key={t.name}
              onPress={() => onPress(t.name)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              accessibilityLabel={t.badge ? `${t.label}, ${t.badge} new` : t.label}
              style={({ pressed }) => [s.item, pressed && s.pressed]}
            >
              <View>
                <Icon name={t.icon} size={22} color={on ? colors.ink : colors.muted} weight={on ? 'fill' : 'regular'} />
                {t.badge ? <View style={s.badge} /> : null}
              </View>
              <Text style={[s.label, oneLine, on && s.labelOn]} numberOfLines={1}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// The lens: a drop of tinted glass sitting on the bar.
const lensGlass = {
  backgroundColor: 'rgba(11,115,102,0.12)', // colors.accent at 12%, so the glass shows through
  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.85), inset 0 -1px 2px rgba(8,60,56,0.08), 0 1px 3px rgba(8,60,56,0.08)',
} as ViewStyle;

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  pill: { height: HEIGHT, borderRadius: HEIGHT / 2, flexDirection: 'row', padding: PAD },
  lensTrack: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: HEIGHT / 2, overflow: 'hidden' },
  lens: { position: 'absolute', top: PAD, left: PAD, bottom: PAD, borderRadius: (HEIGHT - PAD * 2) / 2 },
  item: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },
  pressed: { transform: [{ scale: 0.96 }], opacity: 0.85 },
  // Same family on and off so labels never shift width; colour carries the state.
  label: { fontFamily: fonts.bodySemi, fontSize: 10.5, lineHeight: 13, fontWeight: '600', letterSpacing: 0.1, color: colors.muted },
  labelOn: { color: colors.ink },
  badge: { position: 'absolute', top: -1, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brandBright, borderWidth: 1.5, borderColor: colors.white },
});
