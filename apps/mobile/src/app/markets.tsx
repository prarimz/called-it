import { Screen, TopBar } from '@/components/ui';
import { MarketsBrowser } from '@/components/MarketsBrowser';
import { useRequireSignIn } from '@/lib/requireSignIn';

/** Every stock, ETF and coin a call can hold, with live prices. Tap one to make a call. */
function MarketsScreen() {
  return (
    <Screen>
      <TopBar title="Markets" />
      <MarketsBrowser />
    </Screen>
  );
}

// Phones sign in first; desktop guests can browse.
export default function Markets() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <MarketsScreen />;
}
