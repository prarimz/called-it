import type { ReactNode } from 'react';
import { Redirect } from 'expo-router';
import { useStore } from '@/state/store';

/**
 * Screens that act on your account (making or backing a call, money, activity, profile).
 * Guests browsing on desktop are sent to sign in first; everyone else sees the screen.
 */
export function NeedsAccount({ children }: { children: ReactNode }) {
  const { user } = useStore();
  if (!user) return <Redirect href="/join" />;
  return <>{children}</>;
}
