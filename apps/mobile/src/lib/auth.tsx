// Native (iOS/Android) for now: the mock sign-in. Privy's Expo SDK needs a
// development build and an app client ID; until then the phone app keeps
// working the old way. Web uses lib/auth.web.tsx (real Privy accounts).
export { AuthProvider, useAuth } from './authMock';
/** Web loads its sign-in provider on demand (see auth.web.tsx); nothing to load here. */
export const preloadAuth = () => {};
