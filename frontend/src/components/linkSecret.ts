import { useSyncExternalStore } from 'react';

const PAGES = ['/nova-senha', '/confirmar-email'];
let link = { id: 0, secret: '' };
const listeners = new Set<() => void>();

/** Takes the secret of an email link (/nova-senha#SECRET) out of the address. It stays only in memory, so loading the page again loses it. */
function take() {
  const { hash, pathname, search } = window.location;
  if (!hash || !PAGES.includes(pathname)) return;
  link = { id: link.id + 1, secret: hash.slice(1) };
  window.history.replaceState(window.history.state, '', pathname + search);
  listeners.forEach((tell) => tell());
}
take(); // while loading, so the router never sees the secret
window.addEventListener('popstate', take); // another link opened in the same tab, which does not load the page again

const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** The last link opened in this tab. "id" changes with each one, even if the secret is the same. */
export const useLinkSecret = () => useSyncExternalStore(subscribe, () => link);
