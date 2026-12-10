// styled-components (inside Privy) runs a dev-only check that calls a hook on purpose and expects
// React's old "Invalid hook call" text. React 19 words it differently, so the check's error leaks
// into Expo's dev error toast, which covers the bottom buttons. Keep it out of the toast; it still
// shows in the console as a warning. Imported by authPrivy.tsx just before Privy, so it wraps the
// overlay's console hook rather than sitting under it.
const LEAK = 'Do not call Hooks inside useEffect(...), useMemo(...), or other built-in Hooks.';

if (__DEV__) {
  const toOverlay = console.error;
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].startsWith(LEAK)) {
      console.warn('[styled-components dev check, harmless]', args[0]);
      return;
    }
    toOverlay(...args);
  };
}

export {};
