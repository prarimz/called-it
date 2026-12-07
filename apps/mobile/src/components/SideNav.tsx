import { useState } from 'react';
import { router, usePathname } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { BrandMark, Wordmark } from './Brand';
import { glassStyle } from './Glass';
import { useStore } from '@/state/store';
import { useAlerts } from '@/lib/alerts';
import { usd } from '@/lib/format';
import { SIDEBAR_W } from '@/lib/layout';
import { colors, fonts, space } from '@/lib/theme';

const ITEMS: { href: '/home' | '/discover' | '/activity' | '/profile'; label: string; icon: IconName }[] = [
  { href: '/home', label: 'Home', icon: 'home' },
  { href: '/discover', label: 'Explore', icon: 'compass' },
  { href: '/activity', label: 'Activity', icon: 'bell' },
  { href: '/profile', label: 'Profile', icon: 'user' },
];

const COLLAPSED_W = 76;
const KEY = 'foresia.sidebarCollapsed';

// Remember the choice per browser. Storage can be blocked; then it just starts open.
function readCollapsed(): boolean {
  try {
    return Platform.OS === 'web' && globalThis.localStorage?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
function saveCollapsed(v: boolean) {
  try {
    globalThis.localStorage?.setItem(KEY, v ? '1' : '0');
  } catch {
    // ignore
  }
}

// Width eases when it collapses (web only; native never shows the sidebar).
const ease = (Platform.OS === 'web' ? { transitionProperty: 'width', transitionDuration: '200ms', transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)' } : {}) as ViewStyle;

/** Desktop navigation: the same four tabs and New call as the phone tab bar, as a left column that folds down to icons. */
export function SideNav() {
  const path = usePathname();
  const { user, cash, resetDraft } = useStore();
  const { unread } = useAlerts();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = () => {
    setCollapsed((c) => {
      saveCollapsed(!c);
      return !c;
    });
  };

  return (
    <View style={[s.wrap, ease, { width: collapsed ? COLLAPSED_W : SIDEBAR_W }, collapsed && s.wrapCollapsed]} accessibilityRole="navigation">
      <View style={[s.top, collapsed && s.topCollapsed]}>
        <Pressable onPress={() => router.navigate('/home')} accessibilityRole="link" accessibilityLabel="Foresia home" style={s.brand}>
          {collapsed ? <BrandMark size={22} /> : <Wordmark size={22} />}
        </Pressable>
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          accessibilityState={{ expanded: !collapsed }}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.fold, (hovered || pressed) && s.foldHover, pressed && { transform: [{ scale: 0.94 }] }]}
        >
          <Icon name={collapsed ? 'chevrons-right' : 'chevrons-left'} size={16} color={colors.muted} weight="bold" />
        </Pressable>
      </View>

      <View style={{ gap: 2 }}>
        {ITEMS.map((it) => {
          const on = path === it.href || (it.href === '/discover' && path.startsWith('/markets'));
          return (
            <Pressable
              key={it.href}
              onPress={() => router.navigate(it.href)}
              accessibilityRole="link"
              accessibilityLabel={it.href === '/activity' && unread ? `${it.label}, ${unread} new` : it.label}
              accessibilityState={{ selected: on }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.item, collapsed && s.itemCollapsed, on && s.itemOn, !on && (hovered || pressed) && s.itemHover]}
            >
              <View>
                <Icon name={it.icon} size={20} color={on ? colors.ink : colors.muted} weight={on ? 'fill' : 'regular'} />
                {it.href === '/activity' && unread > 0 && collapsed ? <View style={s.dot} /> : null}
              </View>
              {!collapsed && <Text style={[s.label, on && s.labelOn, { flex: 1 }]}>{it.label}</Text>}
              {!collapsed && it.href === '/activity' && unread > 0 ? <View style={s.count}><Text style={s.countText}>{unread > 9 ? '9+' : unread}</Text></View> : null}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => {
          if (!user) return router.push('/join');
          resetDraft();
          router.push('/take/new');
        }}
        accessibilityRole="button"
        accessibilityLabel="New call"
        style={({ pressed }) => [s.newCall, collapsed && s.newCallCollapsed, pressed && { transform: [{ scale: 0.97 }] }]}
      >
        <Icon name="plus" size={16} color={colors.white} />
        {!collapsed && <Text style={s.newCallText}>New call</Text>}
      </Pressable>

      <View style={{ flex: 1 }} />

      {!user ? (
        <Pressable onPress={() => router.push('/join')} accessibilityRole="button" accessibilityLabel="Sign in" style={({ pressed }) => [s.signIn, collapsed && s.signInCollapsed, pressed && { opacity: 0.7 }]}>
          {collapsed ? <Icon name="user" size={18} color={colors.ink} /> : <Text style={s.signInText}>Sign in</Text>}
        </Pressable>
      ) : !collapsed && (
        <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel={`Balance ${usd(cash)}. Add money`} style={({ pressed }) => [s.balance, pressed && { opacity: 0.7 }]}>
          <Text style={s.balanceLabel}>Balance</Text>
          <Text style={s.balanceValue}>{usd(cash)}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { overflow: 'hidden', paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.lg, gap: space.lg, ...glassStyle('thin'), borderRadius: 0, borderTopWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0 },
  wrapCollapsed: { paddingHorizontal: space.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  topCollapsed: { flexDirection: 'column', gap: space.md },
  brand: { paddingHorizontal: space.sm, height: 44, justifyContent: 'center' },
  // Round, quiet control: no fill at rest, a soft one on hover. The double chevron shows which way it folds.
  fold: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  foldHover: { backgroundColor: colors.fill },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 44, paddingHorizontal: space.md, borderRadius: 12 },
  itemCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },
  itemOn: { backgroundColor: colors.fill },
  itemHover: { backgroundColor: 'rgba(14,14,16,0.04)' },
  label: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted },
  labelOn: { fontFamily: fonts.bodySemi, color: colors.ink },
  dot: { position: 'absolute', top: -1, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brandBright, borderWidth: 1.5, borderColor: colors.white },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandBright },
  countText: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.white, fontVariant: ['tabular-nums'] },
  newCall: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, height: 44, borderRadius: 22, backgroundColor: colors.ink },
  newCallCollapsed: { width: 44, alignSelf: 'center', gap: 0 },
  newCallText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
  signIn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  signInCollapsed: { width: 44, alignSelf: 'center' },
  signInText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  balance: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2 },
  balanceLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  balanceValue: { fontFamily: fonts.bodySemi, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
});
