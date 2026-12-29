import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AppRoot, createQueryClient } from './AppRoot';
import { ANA, BENTO, fakeServer, PASSWORD } from './test/fakeServer';
import type { Broker } from './api';

// What belongs to one account never shows, nor is sent, once another one takes the same tab.

const OFFER = /Cliente Alfa: próximo contato em/;
const ACCOUNT_DELETED = 'Sua conta e seus cadastros foram excluídos.';

let server: ReturnType<typeof fakeServer>;
let queryClient: ReturnType<typeof createQueryClient>;

beforeEach(() => {
  server = fakeServer();
  vi.stubGlobal('fetch', server.fetch);
  vi.stubGlobal('scrollTo', () => {});
});
afterEach(() => {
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
const back = () => act(async () => { window.history.back(); await new Promise((ok) => setTimeout(ok, 100)); });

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
    expect(screen.getByText(OFFER)).toBeTruthy(); // still Ana's tab, and not timed out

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
