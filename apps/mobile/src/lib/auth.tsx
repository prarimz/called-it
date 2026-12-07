import type { ReactNode } from 'react';
import { useStore } from '@/state/store';
import type { Auth } from './authTypes';

/**
 * Native (iOS/Android) for now: the mock sign-in. Privy's Expo SDK needs a
 * development build and an app client ID; until then the phone app keeps
 * working the old way. Web uses lib/auth.web.tsx (real Privy accounts).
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
