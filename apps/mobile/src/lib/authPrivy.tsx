// First: keeps a harmless styled-components dev warning (from Privy) out of the error toast.
import './devLogs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PrivyProvider, useLoginWithEmail, useLoginWithOAuth, usePrivy } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth/solana';
import { useStore, type SignInMethod } from '@/state/store';
import { PRIVY_APP_ID, type Auth } from './authTypes';
import { loadMyTakes, setTokenGetter } from './sync';

/**
 * Web sign-in through Privy: email codes, Google and Apple, plus a Solana
 * account created for every user. (Native uses lib/auth.tsx until the Privy
 * Expo SDK is set up in a development build.)
 *
 * Privy and its wallet libraries are about 2 MB, so this module is loaded on
 * demand by lib/auth.web.tsx and rendered beside the app, not around it. It
 * hands its sign-in methods back through `publish`.
 */
export default function PrivyBridge({ publish }: { publish: (auth: Auth) => void }) {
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
      <Publish publish={publish} />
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

/** Hands the app a sign-in object, rebuilt only when ready, signed-in or error changes. */
function Publish({ publish }: { publish: (auth: Auth) => void }) {
  const { ready, authenticated, logout, getAccessToken } = usePrivy();
  const { signOut } = useStore();
  const [error, setError] = useState<string | null>(null);
  const emailLogin = useLoginWithEmail({ onError: () => setError('That didn’t work. Check the code and try again.') });
  const oauthLogin = useLoginWithOAuth({ onError: () => setError('Sign-in was cancelled or failed. Try again.') });
  // The methods read the latest hooks, so the object only changes when what screens show changes.
  const latest = useRef({ logout, getAccessToken, signOut, email: emailLogin, oauth: oauthLogin });
  latest.current = { logout, getAccessToken, signOut, email: emailLogin, oauth: oauthLogin };
  const auth = useMemo(() => makeAuth(ready, authenticated, error, setError, latest), [ready, authenticated, error]);
  useEffect(() => publish(auth), [auth, publish]);
  return null;
}

function makeAuth(
  ready: boolean,
  authenticated: boolean,
  error: string | null,
  setError: (e: string | null) => void,
  latest: { current: { logout: () => Promise<void>; getAccessToken: () => Promise<string | null>; signOut: () => void; email: ReturnType<typeof useLoginWithEmail>; oauth: ReturnType<typeof useLoginWithOAuth> } },
): Auth {
  return {
    real: true,
    ready,
    authenticated,
    error,
    async sendEmailCode(address) {
      setError(null);
      try {
        await latest.current.email.sendCode({ email: address });
      } catch {
        setError('Couldn’t send a code to that email.');
        throw new Error('send failed');
      }
    },
    async verifyEmailCode(code) {
      setError(null);
      try {
        await latest.current.email.loginWithCode({ code });
      } catch {
        setError('That code didn’t work. Check it and try again.');
        throw new Error('verify failed');
      }
    },
    async oauth(provider) {
      setError(null);
      // Redirects to the provider and back; AuthSync picks the user up on return.
      try {
        await latest.current.oauth.initOAuth({ provider });
      } catch {
        setError(`${provider === 'google' ? 'Google' : 'Apple'} sign-in isn’t available yet. Use email instead.`);
      }
    },
    async logout() {
      await latest.current.logout();
      latest.current.signOut();
    },
    getToken: () => latest.current.getAccessToken(),
  };
}
