/** Public Privy app id. The app secret never ships in the app; only apps/api uses it. */
export const PRIVY_APP_ID = process.env.EXPO_PUBLIC_PRIVY_APP_ID ?? 'cmxcy7zkt02m90glbkg781ka0';

export interface Auth {
  /** True where real accounts exist (web). False means the mock sign-in. */
  real: boolean;
  ready: boolean;
  authenticated: boolean;
  error: string | null;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (code: string) => Promise<void>;
  oauth: (provider: 'google' | 'apple') => Promise<void>;
  logout: () => Promise<void>;
  /** Privy access token for API calls ("Authorization: Bearer ..."), or null. */
  getToken: () => Promise<string | null>;
}
