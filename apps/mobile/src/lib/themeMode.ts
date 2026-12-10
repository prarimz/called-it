import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { PALETTES } from './theme';

/**
 * Light / dark / system. On web the palettes are CSS variables (see theme.ts):
 * this writes both sets once and flips `data-theme` on <html>, so every screen
 * recolours instantly with no re-render. The choice is kept in localStorage.
 */
export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'foresia.theme';
const WEB = Platform.OS === 'web' && typeof document !== 'undefined';

const read = (): ThemeMode => {
  try {
    const v = WEB ? localStorage.getItem(KEY) : null;
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'dark';
  } catch {
    return 'dark';
  }
};

let mode: ThemeMode = read();
const listeners = new Set<() => void>();
const media = WEB && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

export const resolved = (m: ThemeMode = mode): 'light' | 'dark' => (m === 'system' ? (media?.matches ? 'light' : 'dark') : m);

function apply() {
  if (!WEB) return;
  const t = resolved();
  document.documentElement.dataset.theme = t;
  document.documentElement.style.colorScheme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PALETTES[t].bg);
}

if (WEB && !document.getElementById('foresia-theme')) {
  const vars = (p: Record<string, string>) => Object.entries(p).map(([k, v]) => `--c-${k}: ${v};`).join(' ');
  const style = document.createElement('style');
  style.id = 'foresia-theme';
  style.textContent = `:root, :root[data-theme="dark"] { ${vars(PALETTES.dark)} } :root[data-theme="light"] { ${vars(PALETTES.light)} } html, body { background: var(--c-bg); }`;
  document.head.appendChild(style);
  apply();
  media?.addEventListener?.('change', () => {
    if (mode === 'system') {
      apply();
      listeners.forEach((l) => l());
    }
  });
}

export function setThemeMode(m: ThemeMode) {
  mode = m;
  try {
    if (WEB) localStorage.setItem(KEY, m);
  } catch {
    // private mode: keep it for this visit only
  }
  apply();
  listeners.forEach((l) => l());
}

/** [chosen mode, the theme actually showing, setter]. */
export function useThemeMode(): [ThemeMode, 'light' | 'dark', (m: ThemeMode) => void] {
  const m = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
    () => mode,
  );
  return [m, resolved(m), setThemeMode];
}
