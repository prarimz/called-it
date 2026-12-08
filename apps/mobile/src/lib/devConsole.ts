/**
 * Dev only. styled-components (pulled in by Privy, our web sign-in) calls useState at load time
 * to check where it was created. React 19 logs that as "Do not call Hooks inside useEffect…",
 * which shows as a red toast in dev. It is harmless and never happens in production builds.
 * Imported first in the root layout so it is in place before Privy loads.
 */
if (process.env.NODE_ENV !== 'production') {
  const original = console.error;
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].startsWith('Do not call Hooks inside useEffect')) return;
    original(...args);
  };
}

export {};
