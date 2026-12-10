import { Platform } from 'react-native';

/** Where share, profile and invite links point until the app has its own domain. */
export const SITE_URL = 'https://called-it.starboydotsolutions.workers.dev';

/** The site links are built on: this page's own origin when it's a real https site, else SITE_URL. */
export function siteOrigin(): string {
  try {
    const o = Platform.OS === 'web' ? globalThis.location?.origin : undefined;
    // A dev server's address is never worth sharing; the live site is.
    if (o && /^https:/.test(o) && !/localhost|127\.0\.0\.1/.test(o)) return o;
  } catch {
    // keep the live site
  }
  return SITE_URL;
}

/** A link as people read it: no scheme, the host cut to its first name ("called-it…/maker/alex"). */
export function shortLink(url: string): string {
  const m = /^[a-z]+:\/\/([^/]+)(.*)$/i.exec(url);
  if (!m) return url;
  const [first, ...rest] = m[1].split('.');
  return `${first}${rest.length > 1 ? '…' : rest.length ? `.${rest[0]}` : ''}${m[2]}`;
}

/**
 * How an invite link reads on screen. The real URL (lib/referrals.ts) still points at the
 * preview host, which is no name to show people; Copy and Share use the real one.
 */
export const inviteLabel = (handle: string) => `Invite link for @${handle.replace(/^@/, '')}`;
