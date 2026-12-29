import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { notifyManager } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { AppRoot, createQueryClient } from '../AppRoot';
import type { Broker } from '../api';
import { fakeServer, PASSWORD } from './fakeServer';

// What the screen tests share: the app in front of the fake server, and how a person uses it.

export let server: ReturnType<typeof fakeServer>;
export let queryClient: ReturnType<typeof createQueryClient>;
/** Time limits of the messages asked for during a test. */
export let heldTimers: number[];

const realSetTimeout = globalThis.setTimeout;

/** Call once at the top of a test file: each test gets a new server and an empty app. */
export function useFakeApp() {
  // A slow computer only makes the tests take longer: waiting for the screen has a generous limit.
  configure({ asyncUtilTimeout: 20_000 });
  beforeEach(() => {
    // Messages close by themselves after some seconds. Here that clock never runs, so only the app can remove them.
    heldTimers = [];
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number, ...args: []) => {
      if (ms === undefined || ms < 3000 || ms > 10_000) return realSetTimeout(run, ms, ...args);
      heldTimers.push(ms);
      return 0;
    }) as typeof setTimeout);
    server = fakeServer();
    vi.stubGlobal('fetch', server.fetch);
    vi.stubGlobal('scrollTo', () => {});
    Element.prototype.scrollIntoView = () => {}; // jsdom does not scroll
  });
  afterEach(async () => {
    notifyManager.setScheduler((run) => setTimeout(run, 0));
    cleanup();
    // A dialog that just closed is still going back in the history, which the next test shares: let it arrive first.
    await new Promise((ok) => { setTimeout(ok, 50); });
    queryClient.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}

export function open(address: string) {
  window.history.replaceState(null, '', address);
  queryClient = createQueryClient();
  render(<AppRoot queryClient={queryClient} />);
}

/** Lets pending answers and saves run, before checking that something did not happen. */
export const settle = () => act(() => new Promise<void>((ok) => { setTimeout(ok, 100); }));
export const click = (element: Element) => act(async () => { fireEvent.click(element); });
export const type = (input: Element, value: string) => act(async () => { fireEvent.change(input, { target: { value } }); });
export const button = async (name: string | RegExp) => click(await screen.findByRole('button', { name }));
export const leaveField = (input: HTMLElement) => act(async () => { input.blur(); });
export const back = () => act(() => new Promise<void>((ok) => {
  window.addEventListener('popstate', () => { setTimeout(ok); }, { once: true });
  window.history.back();
}));

/** Comes back to the tab, which reloads what is on screen. */
export const returnToTab = () => act(async () => { window.dispatchEvent(new Event('visibilitychange')); });
export const loginDialog = () => screen.queryByLabelText('Entrar de novo');

/** Another tab logs in to another account, and this one finds out on its next request. */
export async function otherTabLogsIn(broker: Broker) {
  server.loginElsewhere(broker);
  await returnToTab();
  await screen.findByLabelText('Entrar de novo');
}

/** The session ends on the server, and the app finds out when it reloads what is on screen, as on returning to the tab. */
export async function expireSession() {
  server.expire();
  await returnToTab();
  await screen.findByLabelText('Entrar de novo');
}

export async function logIn(broker: Broker) {
  const login = within(await screen.findByLabelText('Entrar de novo'));
  await type(login.getByLabelText('E-mail'), broker.email);
  await type(login.getByLabelText('Senha'), PASSWORD);
  await click(login.getByRole('button', { name: 'Entrar' }));
  await waitFor(() => expect(screen.queryByLabelText('Entrar de novo')).toBeNull());
  await settle();
}
