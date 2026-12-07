import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { glassStyle } from './Glass';
import { colors } from '@/lib/theme';
import type { TabItem } from './LiquidTabBar';

/**
 * A small frosted pill of icons, floating above the content, with a separate
 * round button for a new call. The current tab sits on a soft mint tile.
 */
export function FloatingTabBar({ tabs, active, onPress, action }: { tabs: TabItem[]; active: string; onPress: (name: string) => void; action: { label: string; onPress: () => void } }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      <View style={[s.pill, glassStyle('bar')]} accessibilityRole="tablist">
        {tabs.map((t) => {
          const on = t.name === active;
          return (
            <Pressable
              key={t.name}
              onPress={() => onPress(t.name)}
              accessibilityRole="tab"
              accessibilityLabel={t.badge ? `${t.label}, ${t.badge} new` : t.label}
              accessibilityState={{ selected: on }}
              aria-selected={on}
              style={({ pressed }) => [s.tab, on && s.tabOn, pressed && !on && { opacity: 0.6 }]}
            >
              <Icon name={t.icon} size={21} color={on ? colors.accent : colors.muted} strokeWidth={1.8} />
              {t.badge ? <View style={s.dot} /> : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} style={({ pressed }) => [s.new, pressed && { transform: [{ scale: 0.95 }] }]}>
        <Icon name="plus" size={22} color={colors.onPrimary} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  pill: { height: 56, paddingHorizontal: 6, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: 2 },
  tab: { width: 56, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.accentSoft },
  dot: { position: 'absolute', top: 9, right: 15, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.card },
  new: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', boxShadow: '0 14px 30px rgba(0,0,0,0.45)' },
});
