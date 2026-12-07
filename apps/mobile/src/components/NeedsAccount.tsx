import type { ReactNode } from 'react';
import { useRequireSignIn } from '@/lib/requireSignIn';

/**
 * Screens that act on your account (making or backing a call, money, activity, profile).
 * Signed-out visitors go to sign in, then come back here; everyone else sees the screen.
 */
export function NeedsAccount({ children }: { children: ReactNode }) {
  const gate = useRequireSignIn();
  return gate ?? <>{children}</>;
}
