import { Redirect, Tabs, router } from 'expo-router';
import type { TabItem } from '@/components/LiquidTabBar';
import { FloatingTabBar } from '@/components/FloatingTabBar';
import { useStore } from '@/state/store';
import { colors } from '@/lib/theme';
import { useDesktop } from '@/lib/layout';
import { useUnread } from '@/components/Approval';

const TABS: TabItem[] = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'discover', label: 'Explore', icon: 'explore' },
  { name: 'activity', label: 'Activity', icon: 'activity' },
  { name: 'profile', label: 'Profile', word: 'You', icon: 'profile' },
];

export default function TabsLayout() {
  const { user, resetDraft } = useStore();
  const desktop = useDesktop();
  const unread = useUnread();
  // Phones start at the welcome screen. Desktop lets guests browse; account screens ask them to sign in (NeedsAccount).
  if (!user && !desktop) return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      // Desktop navigates from the sidebar (see SideNav).
      tabBar={({ state, navigateToTab }) => desktop ? null : (
        <FloatingTabBar
          tabs={TABS.map((t) => (t.name === 'activity' ? { ...t, badge: unread } : t))}
          active={state.routes[state.index].name}
          onPress={(name) => {
            const route = state.routes.find((r) => r.name === name);
            if (route) navigateToTab(route.key);
          }}
          action={{
            label: 'New call',
            onPress: () => {
              resetDraft();
              router.push('/take/new');
            },
          }}
        />
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
