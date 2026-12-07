import { Redirect, Tabs, router } from 'expo-router';
import { LiquidTabBar, type TabItem } from '@/components/LiquidTabBar';
import { useStore } from '@/state/store';
import { colors } from '@/lib/theme';

const TABS: TabItem[] = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'discover', label: 'Discover', icon: 'compass' },
  { name: 'activity', label: 'Activity', icon: 'bell' },
  { name: 'profile', label: 'Profile', icon: 'user' },
];

export default function TabsLayout() {
  const { user, resetDraft } = useStore();
  if (!user) return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      tabBar={({ state, navigateToTab }) => (
        <LiquidTabBar
          tabs={TABS}
          active={state.routes[state.index].name}
          onPress={(name) => {
            const route = state.routes.find((r) => r.name === name);
            if (route) navigateToTab(route.key);
          }}
          action={{
            label: 'Take',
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
