import { router, type Href } from 'expo-router';

const TABS = ['/home', '/discover', '/activity', '/profile'];

/** Where a just-signed-in user goes: their first call if they have none, otherwise Home. */
export function landingPath(hasCalls: boolean): string {
  return hasCalls ? '/home' : '/take/new';
}

/** Go to a landing screen. Anything that isn't a tab opens over Home, so closing it lands there. */
export function goToLanding(path: string) {
  if (TABS.includes(path)) {
    router.replace(path as Href);
    return;
  }
  router.replace('/home');
  router.push(path as Href);
}
