import type { ReactNode } from 'react';
import { useStore } from '@/state/store';
import type { Auth } from './authTypes';

/**
 * Local sign-in with no account behind it: used on native until Privy's Expo
 * SDK is set up, and on web when built with EXPO_PUBLIC_DEMO_AUTH=1 (local
 * demos and design reviews; never set for production builds).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAuth(): Auth {
  const { user, signOut } = useStore();
  return {
    real: false,
    ready: true,
    authenticated: Boolean(user),
    error: null,
    sendEmailCode: async () => {},
    verifyEmailCode: async () => {},
    oauth: async () => {},
    logout: async () => signOut(),
    getToken: async () => null,
  };
}
