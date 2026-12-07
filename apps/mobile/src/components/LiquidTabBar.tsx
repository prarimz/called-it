import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './Icon';
import { colors } from '@/lib/theme';

export interface TabItem {
  name: string;
  label: string;
  icon: IconName;
}

const PAD = 5;
const HEIGHT = 62;
const NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Floating glass tab bar: a frosted pill of equal items with New take in the
 * middle (styled like a tab), and a lens that slides between tabs with a little stretch.
 * Web gets real backdrop blur; native gets a frosted fill until we add a
 * native glass module (needs approval: expo-glass-effect).
 */
export function LiquidTabBar({ tabs, active, onPress, action }: { tabs: TabItem[]; active: string; onPress: (name: string) => void; action: { label: string; onPress: () => void } }) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);

  // Equal slots with New take in the middle, styled like a tab.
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

  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 14) }]}>
      <View style={[s.pill, glass]} onLayout={onLayout} accessibilityRole="tablist">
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
                accessibilityLabel={action.label}
                style={({ pressed }) => [s.item, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
              >
                <Icon name="plus-circle" size={22} color={colors.muted} strokeWidth={1.8} />
                <Text style={[s.label, { color: colors.muted }]}>{action.label}</Text>
              </Pressable>
            );
          }
          const on = t.name === active;
          return (
            <Pressable
              key={t.name}
              onPress={() => onPress(t.name)}
              accessibilityRole="tab"
              aria-selected={on}
              accessibilityLabel={t.label}
              style={({ pressed }) => [s.item, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
            >
              <Icon name={t.icon} size={22} color={on ? colors.ink : colors.muted} weight={on ? 'fill' : 'regular'} />
              <Text style={[s.label, { color: on ? colors.ink : colors.muted }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// backdropFilter only exists on web; native ignores it.
const glass = {
  backgroundColor: Platform.OS === 'web' ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.9)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.75)',
  boxShadow: '0 10px 30px rgba(14,14,16,0.14), 0 1px 2px rgba(14,14,16,0.06), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 1px rgba(14,14,16,0.04)',
  ...(Platform.OS === 'web' ? { backdropFilter: 'blur(22px) saturate(190%)', WebkitBackdropFilter: 'blur(22px) saturate(190%)' } : null),
} as ViewStyle;

const lensGlass = {
  backgroundColor: 'rgba(14,14,16,0.07)',
  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.7), inset 0 -1px 2px rgba(14,14,16,0.06)',
} as ViewStyle;


const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  pill: { height: HEIGHT, borderRadius: HEIGHT / 2, flexDirection: 'row', padding: PAD },
  lensTrack: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: HEIGHT / 2, overflow: 'hidden' },
  lens: { position: 'absolute', top: PAD, left: PAD, bottom: PAD, borderRadius: (HEIGHT - PAD * 2) / 2 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.1 },
});
