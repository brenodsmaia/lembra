import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { notifyManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AppRoot, createQueryClient } from './AppRoot';
import { ANA, BENTO, fakeServer, PASSWORD } from './test/fakeServer';
import type { Broker } from './api';

// What belongs to one account never shows, nor is sent, once another one takes the same tab.

const OFFER = /Cliente Alfa: próximo contato em/;
const ACCOUNT_DELETED = 'Sua conta e seus cadastros foram excluídos.';

// A slow computer only makes the tests take longer: waiting for the screen has a generous limit.
configure({ asyncUtilTimeout: 20_000 });
const realSetTimeout = globalThis.setTimeout;
/** Time limits of the messages asked for during a test. */
let heldTimers: number[];

let server: ReturnType<typeof fakeServer>;
let queryClient: ReturnType<typeof createQueryClient>;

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
afterEach(() => {
  notifyManager.setScheduler((run) => setTimeout(run, 0));
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(address: string) {
  window.history.replaceState(null, '', address);
  queryClient = createQueryClient();
  render(<AppRoot queryClient={queryClient} />);
}

/** Lets pending answers and saves run, before checking that something did not happen. */
const settle = () => act(() => new Promise<void>((ok) => { setTimeout(ok, 100); }));
const click = (element: Element) => act(async () => { fireEvent.click(element); });
const type = (input: Element, value: string) => act(async () => { fireEvent.change(input, { target: { value } }); });
const button = async (name: string | RegExp) => click(await screen.findByRole('button', { name }));
const back = () => act(() => new Promise<void>((ok) => {
  window.addEventListener('popstate', () => { setTimeout(ok); }, { once: true });
  window.history.back();
}));

/** Comes back to the tab, which reloads what is on screen. */
const returnToTab = () => act(async () => { window.dispatchEvent(new Event('visibilitychange')); });
const loginDialog = () => screen.queryByLabelText('Entrar de novo');
/** What the server accepted from a tab showing one account while the session was of another. */
const accepted = () => server.requests.filter((r) => r.broker !== null && r.broker !== String(r.session) && r.status! < 300 && !r.path.startsWith('/api/auth/'));
/** Requests that reached the session of the second account. */
const inBentosSession = () => server.requests.filter((r) => r.session === BENTO.id);

/** Another tab logs in to the second account, and this one finds out on its next request. */
async function otherTabLogsIn() {
  server.loginElsewhere(BENTO);
  await returnToTab();
  await screen.findByLabelText('Entrar de novo');
}

/** The session ends on the server, and the app finds out when it reloads what is on screen, as on returning to the tab. */
async function expireSession() {
  server.expire();
  await act(async () => { window.dispatchEvent(new Event('visibilitychange')); });
  await screen.findByLabelText('Entrar de novo');
}

async function logIn(broker: Broker) {
  const login = within(await screen.findByLabelText('Entrar de novo'));
  await type(login.getByLabelText('E-mail'), broker.email);
  await type(login.getByLabelText('Senha'), PASSWORD);
  await click(login.getByRole('button', { name: 'Entrar' }));
  await waitFor(() => expect(screen.queryByLabelText('Entrar de novo')).toBeNull());
  await settle();
}

async function talkToday() {
  await button('Falei hoje com Cliente Alfa');
  await screen.findByText(OFFER);
}

/** Opens Ana's contact from the list, so Back has somewhere to go, and leaves a change typed but not saved. */
async function editContact() {
  open('/pessoas');
  await click(await screen.findByText('Cliente Alfa'));
  const name = await screen.findByLabelText<HTMLInputElement>(/^Nome/);
  await act(async () => { name.focus(); });
  await type(name, 'Cliente Alfa Editado');
  return name;
}
/** Back, then waits for the panel to slide out: only then is the form gone. */
async function closeSheet() {
  await back();
  await waitFor(() => expect(screen.queryByLabelText(/^Nome/)).toBeNull());
}
const leaveField = (input: HTMLElement) => act(async () => { input.blur(); });

const nothingOfAnaOnScreen = () => expect(document.body.textContent).not.toMatch(/Cliente Alfa|Padaria Inventada|11\.111\.111/);

describe('another account takes the tab', () => {
  test('S1: an open message goes away with its buttons, and does not come back', async () => {
    open('/');
    await talkToday();
    await expireSession();
    expect(screen.getByText(OFFER)).toBeTruthy(); // still Ana's tab
    expect(heldTimers).toContain(10_000); // and its time limit is not running: only the switch can remove it

    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    expect(screen.queryByText(OFFER)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desfazer', hidden: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Anotar', hidden: true })).toBeNull();

    await expireSession();
    await logIn(ANA);
    await screen.findByText('Cliente Alfa');
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  test('S2: an edit not saved yet is dropped, with no request and no name on screen', async () => {
    const name = await editContact();
    await expireSession();
    await leaveField(name);
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');

    expect(server.sent('PUT').filter((r) => r.session === BENTO.id)).toEqual([]);
    nothingOfAnaOnScreen();
  });

  test('S2, queued: a save waiting for the one in flight is not sent', async () => {
    const save = server.hold('PUT /api/people/11');
    const name = await editContact();
    await leaveField(name);
    await save.arrived;
    await act(async () => { name.focus(); });
    await type(name, 'Cliente Alfa Outra Vez');
    await leaveField(name);

    await expireSession();
    await logIn(BENTO);
    await act(async () => { save.release(); });
    await settle();

    expect(server.sent('PUT').map((r) => r.session)).toEqual([ANA.id]);
    nothingOfAnaOnScreen();
  });

  test('a dropped edit is not sent either when the first account returns', async () => {
    const save = server.hold('PUT /api/people/11');
    const name = await editContact();
    await leaveField(name);
    await save.arrived;
    await act(async () => { name.focus(); });
    await type(name, 'Cliente Alfa Outra Vez');
    await leaveField(name);

    await expireSession();
    await logIn(BENTO);
    await expireSession();
    await logIn(ANA);
    await act(async () => { save.release(500); });
    await settle();

    expect(server.sent('PUT')).toHaveLength(1);
    expect(screen.queryByText(/não foi salva/)).toBeNull();
  });

  test('S3: a save that fails after the switch shows nothing', async () => {
    const save = server.hold('PUT /api/people/11');
    const name = await editContact();
    await leaveField(name);
    await save.arrived;
    await closeSheet();

    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    await act(async () => { save.release(500); });
    await settle();

    expect(screen.queryByText(/não foi salva/)).toBeNull();
    nothingOfAnaOnScreen();
  });

  test('"Falei hoje" waiting for a save is not sent', async () => {
    const save = server.hold('PUT /api/people/11');
    await editContact(); // "Falei hoje" saves it first
    await button('Falei hoje');
    await save.arrived;

    await expireSession();
    await logIn(BENTO);
    await act(async () => { save.release(); });
    await settle();

    expect(server.sent('POST /api/people')).toEqual([]);
  });

  test('"Desfazer" does not try a second time', async () => {
    open('/');
    await talkToday();
    await button('Anotar');
    await type(await screen.findByLabelText('O que ficou combinado'), 'Conversa inventada');
    await button('Salvar');
    await screen.findByText(/Cliente Alfa: próximo contato em/);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const undo = server.hold('POST /api/people/11/conversations/undo');
    await button('Desfazer');
    await undo.arrived;
    await expireSession();
    await logIn(BENTO);
    await act(async () => { undo.release(404); });
    await settle();

    expect(server.sent('POST /api/people/11/conversations/undo')).toHaveLength(1);
    nothingOfAnaOnScreen();
  });

  test('a contact deletion that ends after the switch shows no name or CNPJ', async () => {
    const deletion = server.hold('DELETE /api/companies/31');
    open('/empresas?contact=companies-31');
    await button('Excluir cadastro');
    await button('Excluir');
    await deletion.arrived;

    await expireSession();
    await logIn(BENTO);
    await act(async () => { deletion.release(); });
    await settle();

    nothingOfAnaOnScreen();
  });

  test('an account deletion that ends after the switch leaves the other account alone', async () => {
    const deletion = server.hold('POST /api/auth/account/deletion');
    open('/conta?excluir=1');
    await type(await screen.findByLabelText('Senha'), PASSWORD);
    await button('Excluir para sempre');
    await deletion.arrived;

    await expireSession();
    await logIn(BENTO);
    await act(async () => { deletion.release(204); });
    await settle();

    expect(screen.queryByText(ACCOUNT_DELETED)).toBeNull();
    expect(screen.getByText('Cliente Beta')).toBeTruthy();
  });

  describe('photos', () => {
    let prepared: (() => void)[] | undefined; // when set, each photo waits here before being ready

    beforeEach(() => {
      prepared = undefined;
      // jsdom cannot open nor draw images.
      vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10 }));
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: () => {} } as any);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => {
        const ready = () => done(new Blob(['photo']));
        if (prepared) prepared.push(ready);
        else ready();
      });
    });

    async function sendThreePhotos() {
      open('/importar');
      const input = await screen.findByLabelText('Enviar fotos', { selector: 'input' });
      await waitFor(() => expect((screen.getByRole('button', { name: 'Enviar fotos' }) as HTMLButtonElement).disabled).toBe(false));
      const files = [1, 2, 3].map((n) => new File(['x'], `foto-${n}.jpg`, { type: 'image/jpeg' }));
      await act(async () => { fireEvent.change(input, { target: { files } }); });
    }

    test('S6: the remaining photos are not sent', async () => {
      const first = server.hold('POST /api/imports/photo');
      await sendThreePhotos();
      await first.arrived;

      await expireSession();
      await logIn(BENTO);
      await act(async () => { first.release(200); });
      await settle();

      expect(server.sent('POST /api/imports/photo').map((r) => r.session)).toEqual([ANA.id]);
      expect(screen.queryByText(/foto-|Lendo foto/)).toBeNull();
    });

    test('a photo being prepared during the switch is not sent', async () => {
      prepared = [];
      await sendThreePhotos();
      await waitFor(() => expect(prepared).toHaveLength(1));

      await expireSession();
      await logIn(BENTO);
      await act(async () => { prepared![0](); });
      await settle();

      expect(server.sent('POST /api/imports/photo')).toEqual([]);
    });
  });
});

describe('leaving the account', () => {
  test('S5: after "Sair", only "Você saiu." shows', async () => {
    const deletion = server.hold('DELETE /api/companies/31');
    open('/empresas');
    await click(await screen.findByText('Padaria Inventada'));
    await button('Excluir cadastro');
    await button('Excluir');
    await deletion.arrived;
    await back(); // the dialog
    await back(); // the sheet
    await button('Sair');
    await screen.findByText('Você saiu.');

    await act(async () => { deletion.release(); });
    await settle();

    expect(screen.getByText('Você saiu.')).toBeTruthy();
    nothingOfAnaOnScreen();
  });

  test('S7: the message about the deleted account shows', async () => {
    open('/conta?excluir=1');
    await type(await screen.findByLabelText('Senha'), PASSWORD);
    await button('Excluir para sempre');

    await screen.findByRole('button', { name: 'Entrar' });
    await settle();
    expect(screen.getByText(ACCOUNT_DELETED)).toBeTruthy();
  });

  test('S8: if "Sair" fails, the error shows and the account stays open', async () => {
    const logout = server.hold('POST /api/auth/logout');
    open('/');
    await button('Sair');
    await logout.arrived;
    await act(async () => { logout.release(503); });

    await screen.findByText('O Lembra está fora do ar no momento. Espere um pouco e tente de novo.');
    expect(screen.getByText('Cliente Alfa')).toBeTruthy();
  });
});

describe('the same account', () => {
  test('S4: the message stays and "Desfazer" works after logging in again', async () => {
    open('/');
    await talkToday();
    await expireSession();
    await logIn(ANA);

    expect(screen.getByText(OFFER)).toBeTruthy();
    await button('Desfazer');
    await waitFor(() => expect(server.sent('POST /api/people/11/conversations/undo').map((r) => r.session)).toEqual([ANA.id]));
  });

  test('S4: what was typed stays and goes on the next save', async () => {
    const name = await editContact();
    await expireSession();
    await leaveField(name);
    await logIn(ANA);

    expect(name.value).toBe('Cliente Alfa Editado');
    await act(async () => { name.focus(); });
    await leaveField(name);
    await waitFor(() => expect(server.sent('PUT').at(-1)).toMatchObject({ session: ANA.id, body: { name: 'Cliente Alfa Editado' } }));
    await screen.findByText('Tudo salvo.');
  });

  test('an expired session is still the same account: a late failure is told', async () => {
    const save = server.hold('PUT /api/people/11');
    const name = await editContact();
    await leaveField(name);
    await save.arrived;
    await closeSheet();
    await expireSession();
    await act(async () => { save.release(500); });

    await screen.findByText(/A última mudança em Cliente Alfa não foi salva/);
  });

  test('S9: Back still saves what is missing, and says which contact failed', async () => {
    const save = server.hold('PUT /api/people/11');
    const retry = server.hold('PUT /api/people/11'); // the form tries once more as it goes away
    await editContact();
    await closeSheet();
    await save.arrived;
    await act(async () => { save.release(500); });
    await retry.arrived;
    await act(async () => { retry.release(500); });

    await screen.findByText('A última mudança em Cliente Alfa não foi salva. Algo deu errado. Tente de novo.');
  });
});

describe('another tab logs in to another account', () => {
  const nothingOfBentoOnScreen = () => expect(document.body.textContent).not.toMatch(/Cliente Beta/);
  const namesOf = (broker: Broker) => server.data[broker.id].people.map((c) => c.name);

  test('T1: the login opens with the first account, and nothing of the other one shows', async () => {
    open('/pessoas');
    await screen.findByText('Cliente Alfa');

    await otherTabLogsIn();
    await settle();

    const login = within(screen.getByLabelText('Entrar de novo'));
    expect(login.getByLabelText<HTMLInputElement>('E-mail').value).toBe(ANA.email);
    nothingOfBentoOnScreen();
    expect(accepted()).toEqual([]);
  });

  test('T2: a new contact is not stored in the other account, and stays typed for the first one', async () => {
    open('/pessoas');
    await button('Nova pessoa');
    const name = await screen.findByLabelText<HTMLInputElement>(/^Nome/);
    await type(name, 'Cliente Gama');
    await type(screen.getByRole('textbox', { name: /^Telefone$/ }), '11900000009');

    server.loginElsewhere(BENTO);
    await button('Cadastrar');
    await screen.findByLabelText('Entrar de novo');
    expect(namesOf(BENTO)).toEqual(['Cliente Beta']);

    await logIn(ANA);
    expect(name.value).toBe('Cliente Gama');
    expect(server.sent('POST /api/people').map((r) => r.status)).toEqual([401]); // nothing went again by itself
    await button('Cadastrar');
    await screen.findByText('Cadastro salvo.');
    expect(namesOf(ANA)).toEqual(['Cliente Alfa', 'Cliente Gama']);
    expect(accepted()).toEqual([]);
  });

  test('T3: an edited contact is not stored there, and the edit stays', async () => {
    const name = await editContact();

    server.loginElsewhere(BENTO);
    await leaveField(name);
    await screen.findByLabelText('Entrar de novo');
    await logIn(ANA);

    expect(name.value).toBe('Cliente Alfa Editado');
    expect(server.sent('PUT').map((r) => r.status)).toEqual([401]);
    expect(namesOf(ANA)).toEqual(['Cliente Alfa']);
    expect(accepted()).toEqual([]);
  });

  test('T3: the import list is not stored there, and stays', async () => {
    open('/importar');
    await button('Começar');
    await type(await screen.findByLabelText(/^Nome/), 'Cliente Delta');
    await button('Adicionar à lista');
    const save = await screen.findByRole<HTMLButtonElement>('button', { name: 'Importar 1' });
    await waitFor(() => expect(save.disabled).toBe(false));

    server.loginElsewhere(BENTO);
    await click(save);
    await screen.findByLabelText('Entrar de novo');
    expect(namesOf(BENTO)).toEqual(['Cliente Beta']);

    await logIn(ANA);
    expect(screen.getByText('Cliente Delta')).toBeTruthy();
    expect(server.sent('POST /api/imports').filter((r) => r.path === '/api/imports').map((r) => r.status)).toEqual([401]);
    expect(accepted()).toEqual([]);
  });

  test('T4: the other account logs in here too: messages and edits of the first one end', async () => {
    open('/');
    await talkToday();
    await otherTabLogsIn();

    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    expect(screen.queryByText(OFFER)).toBeNull();
    nothingOfAnaOnScreen();
    expect(accepted()).toEqual([]);
  });

  test('T8: a deletion whose answer got lost is not announced, and the other account is not touched', async () => {
    const deletion = server.hold('POST /api/auth/account/deletion');
    open('/conta?excluir=1');
    await type(await screen.findByLabelText('Senha'), PASSWORD);
    await button('Excluir para sempre');
    await deletion.arrived;
    server.loginElsewhere(BENTO);
    await act(async () => { deletion.release('lost'); });
    await screen.findByText(/não sabemos se a conta foi excluída/);

    await button('Excluir para sempre'); // tries again to find out
    await screen.findByText(/Sua sessão terminou/);

    expect(screen.queryByText(ACCOUNT_DELETED)).toBeNull();
    nothingOfBentoOnScreen();
    expect(namesOf(BENTO)).toEqual(['Cliente Beta']);
    expect(accepted()).toEqual([]);
  });
});

describe('a late answer in the same tab', () => {
  test.each([['another account', BENTO], ['the same account again', ANA]])('T5: a late 401 does not ask for the login after %s logs in', async (_, next) => {
    const save = server.hold('PUT /api/people/11');
    const name = await editContact();
    await leaveField(name);
    await save.arrived;
    await expireSession();
    await logIn(next);

    await act(async () => { save.release(401); });
    await settle();
    expect(loginDialog()).toBeNull();
    // Whoever sent it is still told, if it is the same account.
    if (next === ANA) expect(screen.getByText(/Foi preciso entrar de novo/)).toBeTruthy();

    await expireSession(); // a 401 of now still opens the login
  });

  // Which is drawn first, the new account or the new address, depends on timing. Both orders are tried.
  test.each([
    ['people-11', 'Cliente Alfa', 'address'], ['companies-31', 'Padaria Inventada', 'address'],
    ['people-11', 'Cliente Alfa', 'account'], ['companies-31', 'Padaria Inventada', 'account'],
  ])('T6: with %s (%s) open, nothing of it is asked for after another logs in, new %s drawn first', async (contact, name, first) => {
    if (first === 'account') notifyManager.setScheduler(queueMicrotask);
    open(`/?contact=${contact}`);
    await screen.findByDisplayValue(name);
    await expireSession();

    await logIn(BENTO);
    await screen.findByText('Cliente Beta');

    const [kind, id] = contact.split('-');
    expect(inBentosSession().filter((r) => r.path.startsWith(`/api/${kind}/${id}`))).toEqual([]);
    nothingOfAnaOnScreen();
  });
});

describe('the address the previous account left', () => {
  test('T6: does not keep the next account from opening the same kind of sheet', async () => {
    notifyManager.setScheduler(queueMicrotask); // the new account drawn before the new address
    open('/pessoas?contact=people-new');
    await screen.findByLabelText(/^Nome/);
    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    expect(screen.queryByRole('button', { name: 'Cadastrar' })).toBeNull();

    await click(screen.getAllByRole('link', { name: 'Pessoas' })[0]);
    await button('Nova pessoa');
    await screen.findByRole('button', { name: 'Cadastrar' });
  });
});

describe('"Sair" confirmed', () => {
  async function leaveWithASaveOnItsWay() {
    const save = server.hold('PUT /api/people/11');
    const logout = server.hold('POST /api/auth/logout');
    const name = await editContact();
    await leaveField(name);
    await save.arrived;
    await closeSheet();
    await button('Sair');
    await logout.arrived;
    const me = server.hold('GET /api/auth/me');
    await act(async () => { logout.release(); });
    await me.arrived;
    return { save, me };
  }

  test('T7: the login shows even if the next request fails, and a late answer says nothing', async () => {
    const { save, me } = await leaveWithASaveOnItsWay();

    await act(async () => { me.release(429); }); // a failure the app does not try again by itself
    await screen.findByRole('button', { name: 'Entrar' });
    await screen.findByText(/Foram muitas tentativas/);
    await act(async () => { save.release(500); });
    await settle();

    expect(screen.queryByText(/não foi salva/)).toBeNull();
    nothingOfAnaOnScreen();

    await type(screen.getByLabelText('E-mail'), BENTO.email);
    await type(screen.getByLabelText('Senha'), PASSWORD);
    await button('Entrar');
    await screen.findByText('Cliente Beta');
  });

  test('T7: the account is over before the next request is answered', async () => {
    const { save } = await leaveWithASaveOnItsWay();

    await act(async () => { save.release(500); });
    await settle();

    expect(screen.queryByText(/não foi salva/)).toBeNull();
    nothingOfAnaOnScreen();
    expect(screen.getByText('Você saiu.')).toBeTruthy();
  });

  test('T7: if the same account comes back, saving and messages work', async () => {
    const { me } = await leaveWithASaveOnItsWay();
    server.loginElsewhere(ANA);
    await act(async () => { me.release(200, ANA); });

    await click(await screen.findByText('Cliente Alfa'));
    const name = await screen.findByLabelText<HTMLInputElement>(/^Nome/);
    await act(async () => { name.focus(); });
    await type(name, 'Cliente Alfa de Volta');
    await leaveField(name);
    await screen.findByText('Tudo salvo.');
    await button('Falei hoje');
    await screen.findByText(/Cliente Alfa de Volta: próximo contato em/);
  });

  // No login happens in this tab here: only the account tells that the late answer is not about it.
  test('T5: a late 401 does not ask for the login if the next request finds another account', async () => {
    const { save, me } = await leaveWithASaveOnItsWay();
    server.loginElsewhere(BENTO);
    await act(async () => { me.release(200, BENTO); });
    await screen.findByText('Cliente Beta');
    await act(async () => { save.release(401); });
    await settle();
    expect(loginDialog()).toBeNull();
  });

  // What the request after "Sair" brings, when someone has already logged in on the screen it showed.
  test.each([['nobody', undefined], ['the previous account', 200]])('T7: if it answers %s after another login, the new account stays', async (_, status) => {
    const { me } = await leaveWithASaveOnItsWay();
    await type(await screen.findByLabelText('E-mail'), BENTO.email);
    await type(screen.getByLabelText('Senha'), PASSWORD);
    await button('Entrar');
    await screen.findByText('Cliente Beta');

    await act(async () => { me.release(status, ANA); });
    await settle();

    expect(screen.getByText(BENTO.name)).toBeTruthy(); // the name at the top
    expect(loginDialog()).toBeNull();
    nothingOfAnaOnScreen();
  });
});

describe('the account of the tab', () => {
  test('T9: every request with an account open says which one it is', async () => {
    open('/');
    await talkToday();
    expect(server.requests[0]).toMatchObject({ path: '/api/auth/me', broker: null }); // not known yet
    await click(screen.getAllByRole('link', { name: 'Pessoas' })[0]);
    await click(await screen.findByText('Cliente Alfa'));
    const name = await screen.findByLabelText<HTMLInputElement>(/^Nome/);
    await act(async () => { name.focus(); });
    await type(name, 'Cliente Alfa Editado');
    await leaveField(name);
    await screen.findByText('Tudo salvo.');
    await closeSheet();
    await click(screen.getAllByRole('link', { name: 'Importar' })[0]);
    const input = await screen.findByLabelText('Enviar planilha', { selector: 'input' });
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'lista.csv')] } }); });
    await click(screen.getByRole('link', { name: 'Minha conta' }));
    await settle();

    const opened = server.requests.slice(1);
    expect(opened.map((r) => r.path)).toEqual(expect.arrayContaining(['/api/schedule', '/api/people', '/api/people/11', '/api/imports/spreadsheet', '/api/auth/account']));
    expect(opened.filter((r) => r.broker !== String(ANA.id))).toEqual([]);

    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    expect(inBentosSession().length).toBeGreaterThan(0);
    expect(inBentosSession().filter((r) => r.broker !== String(BENTO.id))).toEqual([]);
  });
});
