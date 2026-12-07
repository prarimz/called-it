import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Wordmark } from './Brand';
import { glassStyle } from './Glass';
import { useStore } from '@/state/store';
import { usd } from '@/lib/format';
import { SIDEBAR_W } from '@/lib/layout';
import { colors, fonts, space } from '@/lib/theme';

const ITEMS: { href: '/home' | '/discover' | '/activity' | '/profile'; label: string; icon: IconName }[] = [
  { href: '/home', label: 'Home', icon: 'home' },
  { href: '/discover', label: 'Explore', icon: 'compass' },
  { href: '/activity', label: 'Activity', icon: 'bell' },
  { href: '/profile', label: 'Profile', icon: 'user' },
];

/** Desktop navigation: the same four tabs and New call as the phone tab bar, as a left column. */
export function SideNav() {
  const path = usePathname();
  const { cash, resetDraft } = useStore();

  return (
    <View style={s.wrap} accessibilityRole="navigation">
      <Pressable onPress={() => router.navigate('/home')} accessibilityRole="link" accessibilityLabel="Foresia home" style={s.brand}>
        <Wordmark size={22} />
      </Pressable>

      <View style={{ gap: 2 }}>
        {ITEMS.map((it) => {
          const on = path === it.href || (it.href === '/discover' && path.startsWith('/markets'));
          return (
            <Pressable
              key={it.href}
              onPress={() => router.navigate(it.href)}
              accessibilityRole="link"
              accessibilityState={{ selected: on }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.item, on && s.itemOn, !on && (hovered || pressed) && s.itemHover]}
            >
              <Icon name={it.icon} size={20} color={on ? colors.ink : colors.muted} weight={on ? 'fill' : 'regular'} />
              <Text style={[s.label, on && s.labelOn]}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => {
          resetDraft();
          router.push('/take/new');
        }}
        accessibilityRole="button"
        style={({ pressed }) => [s.newCall, pressed && { transform: [{ scale: 0.98 }] }]}
      >
        <Icon name="plus" size={16} color={colors.white} />
        <Text style={s.newCallText}>New call</Text>
      </Pressable>

      <View style={{ flex: 1 }} />

      <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel={`Balance ${usd(cash)}. Add money`} style={({ pressed }) => [s.balance, pressed && { opacity: 0.7 }]}>
        <Text style={s.balanceLabel}>Balance</Text>
        <Text style={s.balanceValue}>{usd(cash)}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: SIDEBAR_W, paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.lg, gap: space.lg, ...glassStyle('thin'), borderRadius: 0, borderTopWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0 },
  brand: { paddingHorizontal: space.sm, height: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 44, paddingHorizontal: space.md, borderRadius: 12 },
  itemOn: { backgroundColor: colors.fill },
  itemHover: { backgroundColor: 'rgba(14,14,16,0.04)' },
  label: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted },
  labelOn: { fontFamily: fonts.bodySemi, color: colors.ink },
  newCall: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, height: 44, borderRadius: 22, backgroundColor: colors.ink },
  newCallText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
  balance: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2 },
  balanceLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  balanceValue: { fontFamily: fonts.bodySemi, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
});
