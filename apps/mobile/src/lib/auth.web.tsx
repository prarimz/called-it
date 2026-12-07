// First: keeps a harmless styled-components dev warning (from Privy) out of the error toast.
import './devLogs';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PrivyProvider, useLoginWithEmail, useLoginWithOAuth, usePrivy } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth/solana';
import { useStore, type SignInMethod } from '@/state/store';
import { PRIVY_APP_ID, type Auth } from './authTypes';
import { loadMyTakes, setTokenGetter } from './sync';
import * as Mock from './authMock';

const DEMO = process.env.EXPO_PUBLIC_DEMO_AUTH === '1';

/**
 * Web sign-in through Privy: email codes, Google and Apple, plus a Solana
 * account created for every user. (Native uses lib/auth.tsx until the Privy
 * Expo SDK is set up in a development build.)
 */
function PrivyAuthProvider({ children }: { children: ReactNode }) {
  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        loginMethods: ['email', 'google'],
        appearance: { theme: 'light', accentColor: '#0B7366', walletChainType: 'solana-only' },
        embeddedWallets: { solana: { createOnLogin: 'users-without-wallets' }, ethereum: { createOnLogin: 'off' } },
      }}
    >
      <AuthSync />
      {children}
    </PrivyProvider>
  );
}

/** Keeps the app's signed-in user in step with Privy, and makes sure they have a Solana account. */
function AuthSync() {
  const { ready, authenticated, user, getAccessToken } = usePrivy();
  const { createWallet } = useCreateWallet();
  const { user: me, signIn, loadTakes } = useStore();
  const creating = useRef(false);
  const loadedFor = useRef<string | null>(null);

  // Signed in: API calls carry the Privy token, and your saved takes come back.
  useEffect(() => {
    if (!ready) return;
    if (!authenticated || !user) {
      setTokenGetter(null);
      loadedFor.current = null;
      return;
    }
    setTokenGetter(() => getAccessToken());
    if (loadedFor.current === user.id) return;
    loadedFor.current = user.id;
    // Null on failure still marks them loaded, so sign-in doesn't wait forever.
    loadMyTakes().then(loadTakes, () => loadTakes(null));
  }, [ready, authenticated, user, getAccessToken, loadTakes]);

  useEffect(() => {
    if (!ready || !authenticated || !user) return;
    const sol = user.linkedAccounts.find(
      (a): a is Extract<typeof a, { type: 'wallet' }> => a.type === 'wallet' && a.chainType === 'solana' && a.walletClientType === 'privy',
    );
    // Privy only auto-creates for its own modal; our screens are custom, so create here.
    if (!sol && !creating.current) {
      creating.current = true;
      createWallet()
        .catch(() => {})
        .finally(() => {
          creating.current = false;
        });
    }
    const email = user.email?.address ?? user.google?.email ?? user.apple?.email ?? undefined;
    const local = email?.split('@')[0] ?? 'you';
    const name = user.google?.name ?? local.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const handle = local.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 15) || 'you';
    const method: SignInMethod = user.google ? 'google' : user.apple ? 'apple' : 'email';
    if (!me || me.privyId !== user.id || me.wallet !== sol?.address) {
      signIn(method, { name, handle, email, wallet: sol?.address, privyId: user.id });
    }
  }, [ready, authenticated, user, me, signIn, createWallet]);

  return null;
}

function usePrivyAuth(): Auth {
  const { ready, authenticated, logout, getAccessToken } = usePrivy();
  const { signOut } = useStore();
  const [error, setError] = useState<string | null>(null);
  const email = useLoginWithEmail({ onError: () => setError('That didn’t work. Check the code and try again.') });
  const oauth = useLoginWithOAuth({ onError: () => setError('Sign-in was cancelled or failed. Try again.') });

  return {
    real: true,
    ready,
    authenticated,
    error,
    async sendEmailCode(address) {
      setError(null);
      try {
        await email.sendCode({ email: address });
      } catch {
        setError('Couldn’t send a code to that email.');
        throw new Error('send failed');
      }
    },
    async verifyEmailCode(code) {
      setError(null);
      try {
        await email.loginWithCode({ code });
      } catch {
        setError('That code didn’t work. Check it and try again.');
        throw new Error('verify failed');
      }
    },
    async oauth(provider) {
      setError(null);
      // Redirects to the provider and back; AuthSync picks the user up on return.
      try {
        await oauth.initOAuth({ provider });
      } catch {
        setError(`${provider === 'google' ? 'Google' : 'Apple'} sign-in isn’t available yet. Use email instead.`);
      }
    },
    async logout() {
      await logout();
      signOut();
    },
    getToken: () => getAccessToken(),
  };
}

export const AuthProvider = DEMO ? Mock.AuthProvider : PrivyAuthProvider;
export const useAuth: () => Auth = DEMO ? Mock.useAuth : usePrivyAuth;
