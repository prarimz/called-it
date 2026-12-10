import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, oneLine, radius } from '@/lib/theme';
import type { TabItem } from './LiquidTabBar';

/**
 * Docked tab bar in words, not icons: the page's paper with a hairline on top.
 * The current tab is marked by a short teal rule sitting on that hairline, like
 * an index tab in a binder. New call is the one solid button, on the right.
 */
export function LedgerTabBar({ tabs, active, onPress, action }: { tabs: TabItem[]; active: string; onPress: (name: string) => void; action: { label: string; onPress: () => void } }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={s.tabs} accessibilityRole="tablist">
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
              style={({ pressed }) => [s.tab, pressed && !on && { opacity: 0.6 }]}
            >
              <View style={[s.rule, on && s.ruleOn]} />
              <View style={s.labelRow}>
                <Text style={[s.label, on && s.labelOn, oneLine]} numberOfLines={1}>{t.label}</Text>
                {t.badge ? <View style={s.dot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} style={({ pressed }) => [s.action, pressed && { opacity: 0.85 }]}>
        <Text style={[s.actionText, oneLine]} numberOfLines={1}>{action.label}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
  tabs: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', marginRight: 18 },
  tab: { minHeight: 52, paddingHorizontal: 2, alignItems: 'flex-start' },
  rule: { height: 2, alignSelf: 'stretch', marginTop: -1, backgroundColor: 'transparent' },
  ruleOn: { backgroundColor: colors.accent },
  labelRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 3, paddingTop: 15 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.muted },
  labelOn: { fontFamily: fonts.bodySemi, color: colors.ink },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 2 },
  action: { marginTop: 9, height: 36, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
});
