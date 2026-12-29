import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { formatDate } from './formats';
import { ANA, BENTO, day } from './test/fakeServer';
import {
  back, button, click, expireSession, leaveField, logIn, open, queryClient, returnToTab, server, settle, type, useFakeApp,
} from './test/screen';

// The last note on top of the contact sheet.

useFakeApp();

/** The limit for the notes never runs out by itself here: a test decides when the second has passed. */
let waits: (() => void)[];
beforeEach(() => {
  waits = [];
  const next = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', (run: () => void, ms?: number, ...args: []) => {
    if (ms !== 1000) return next(run, ms, ...args);
    waits.push(run);
    return 0;
  });
});
const oneSecondPasses = () => act(async () => { waits.forEach((run) => run()); });

const NOTES = 'GET /api/people/11/conversations';
const OLD = 'Pediu a tabela nova.';
const NEW = 'Ligar depois do dia 10.';
const LOADING = 'Carregando a última anotação...';
const FAILED = 'A última anotação não carregou. Tente de novo em Conversas, no fim da ficha.';

const block = () => screen.queryByRole('region', { name: 'Última anotação' });
const top = () => within(screen.getByRole('region', { name: 'Última anotação' }));
const list = () => within(screen.getByRole('region', { name: 'Conversas' }));
const nameField = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Nome/ });
const twoNotes = () => { server.addNote(11, day(-20), OLD); server.addNote(11, day(-2), NEW); };
const openSheet = async (contact = 'people-11') => {
  open(`/?contact=${contact}`);
  await screen.findByRole('button', { name: 'Excluir cadastro' });
};
const onTop = async (text: string) => waitFor(() => expect(top().getByText(text)).toBeTruthy());

async function write(text: string) {
  await click(list().getByRole('button', { name: 'Anotar conversa' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Anotar conversa' }));
  await type(dialog.getByLabelText('O que ficou combinado'), text);
  await click(dialog.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Anotar conversa' })).toBeNull());
}
async function erase(position: number) {
  await settle(); // a dialog that just closed is still going back in the history
  await click(list().getAllByRole('button', { name: /^Apagar anotação/ })[position]);
  const dialog = within(await screen.findByRole('dialog', { name: 'Apagar esta anotação?' }));
  await click(dialog.getByRole('button', { name: 'Apagar' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Apagar esta anotação?' })).toBeNull());
}

describe('N1: what shows', () => {
  test.each([['people-11', 11, /^Nome/], ['companies-31', 31, /^Nome fantasia/]])('%s: the newest note, before the first field', async (contact, id, field) => {
    server.addNote(id, day(-2), 'Do mesmo dia, criada antes.');
    server.addNote(id, day(-2), NEW);
    server.addNote(id, day(-20), OLD); // created last, but of an older day
    await openSheet(contact);

    expect(top().getByRole('heading', { level: 3, name: 'Última anotação' })).toBeTruthy();
    expect(top().getByText(formatDate(day(-2)))).toBeTruthy();
    expect(top().getByText(NEW)).toBeTruthy();
    expect(top().queryByText(OLD)).toBeNull();
    expect(list().getAllByRole('listitem').map((li) => li.textContent)).toEqual([NEW, 'Do mesmo dia, criada antes.', OLD].map((t) => expect.stringContaining(t)));
    expect(block()!.compareDocumentPosition(screen.getByLabelText(field)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(top().queryByRole('button')).toBeNull(); // jsdom cuts nothing off, and has no ResizeObserver
  });

  test('without notes, nothing: no title and no empty box', async () => {
    await openSheet();
    await list().findByText('Nenhuma conversa anotada ainda.');
    expect(block()).toBeNull();
    expect(screen.queryByText('Última anotação')).toBeNull();
  });

  test('a new contact shows nothing and asks for no notes', async () => {
    open('/?contact=people-new');
    await screen.findByRole('button', { name: 'Cadastrar' });
    await settle();
    expect(block()).toBeNull();
    expect(server.requests.filter((r) => r.path.includes('conversations'))).toEqual([]);
  });

  test('nothing is kept after closing: the next sheet does not open with an old note', async () => {
    const note = server.addNote(11, day(-2), NEW);
    open('/pessoas');
    await click(await screen.findByText('Cliente Alfa'));
    await screen.findByText(NEW, { selector: 'section[aria-labelledby="last-note-title"] p' });
    await back();
    await waitFor(() => expect(screen.queryByLabelText(/^Nome/)).toBeNull());
    expect(queryClient.getQueryData(['conversations', 'people', 11])).toBeUndefined();

    server.removeNote(11, note.id); // erased on another device
    const notes = server.hold(NOTES);
    await click(screen.getByText('Cliente Alfa'));
    await notes.arrived;
    await screen.findByRole('button', { name: 'Fechar' });
    expect(screen.queryByText(NEW)).toBeNull();
    await act(async () => { notes.release(); });
    await screen.findByRole('button', { name: 'Excluir cadastro' });
    expect(block()).toBeNull();
  });
});

test('N2: a new note goes on top; "Desfazer" and erasing bring the previous one back, or nothing', async () => {
  server.addNote(11, day(-20), OLD);
  await openSheet();
  await write(NEW);
  await onTop(NEW);
  await click(await screen.findByRole('button', { name: 'Desfazer', hidden: true }));
  await onTop(OLD);
  expect(screen.queryByText(NEW)).toBeNull();

  await write(NEW);
  await onTop(NEW);
  await erase(1); // the old one
  await waitFor(() => expect(list().getAllByRole('listitem')).toHaveLength(1));
  expect(top().getByText(NEW)).toBeTruthy();
  server.addNote(11, day(-20), OLD);
  await returnToTab();
  await waitFor(() => expect(list().getAllByRole('listitem')).toHaveLength(2));
  await erase(0); // the newest
  await onTop(OLD);
  await erase(0); // the only one
  await waitFor(() => expect(block()).toBeNull());
});

test.each([['without notes', false], ['with a note', true]])('N3: "Falei hoje" %s leaves the block as it was', async (_, has) => {
  if (has) server.addNote(11, day(-2), NEW);
  await openSheet();
  await settle();
  const before = block()?.textContent;
  await button('Falei hoje');
  await settle();
  expect(server.sent('POST /api/people/11/conversations')).toHaveLength(1);
  expect(server.sent(NOTES).length).toBeGreaterThan(1); // asked again
  expect(block()?.textContent).toBe(before);
});

describe('N4: slow notes', () => {
  test('they are asked for with the contact, and the form waits to show everything at once', async () => {
    twoNotes();
    const contact = server.hold('GET /api/people/11');
    const notes = server.hold(NOTES);
    open('/?contact=people-11');
    await contact.arrived;
    await notes.arrived; // asked for before the contact answered
    expect(waits).toEqual([]); // the second only counts from the contact
    await act(async () => { contact.release(); });
    await settle();
    expect(screen.queryByLabelText(/^Nome/)).toBeNull();
    await act(async () => { notes.release(); });
    await screen.findByLabelText(/^Nome/);
    expect(top().getByText(NEW)).toBeTruthy();
    expect(screen.queryByText(LOADING)).toBeNull();
  });

  test('opening the sheet asks for them once', async () => {
    twoNotes();
    await openSheet();
    await settle();
    expect(server.sent(NOTES)).toHaveLength(1);
  });

  test('after one second the form opens, and what is typed stays when they arrive', async () => {
    twoNotes();
    const notes = server.hold(NOTES);
    open('/?contact=people-11');
    await notes.arrived;
    await waitFor(() => expect(waits).not.toEqual([]));
    await settle();
    expect(screen.queryByLabelText(/^Nome/)).toBeNull();

    await oneSecondPasses();
    const name = nameField();
    expect(top().getByText(LOADING)).toBeTruthy();
    await type(name, 'Nome Digitado');
    await act(async () => { notes.release(); });
    await onTop(NEW);
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(nameField()).toBe(name);
    expect(name.value).toBe('Nome Digitado');
  });

  test('the sheet can be saved and closed while they never arrive', async () => {
    const notes = server.hold(NOTES);
    open('/?contact=people-11');
    await notes.arrived;
    await waitFor(() => expect(waits).not.toEqual([]));
    await oneSecondPasses();
    await act(async () => { nameField().focus(); });
    await type(nameField(), 'Nome Salvo');
    await leaveField(nameField());
    await screen.findByText('Tudo salvo.');
    await button('Fechar');
    await waitFor(() => expect(screen.queryByLabelText(/^Nome/)).toBeNull());
    expect(server.data[ANA.id].people[0].name).toBe('Nome Salvo');
  });

  test('a contact that fails says so at once, without waiting for the notes', async () => {
    const contact = server.hold('GET /api/people/11');
    const notes = server.hold(NOTES);
    open('/?contact=people-11');
    await notes.arrived;
    await contact.arrived;
    await act(async () => { contact.release(400); });
    await screen.findByRole('button', { name: 'Tentar de novo' });
    expect(screen.queryByLabelText(/^Nome/)).toBeNull();
  });
});

describe('N4b: a read of the notes that started before a change does not count after it', () => {
  const NOTHING = { items: [], total: 0 }; // what the server answered before the change, arriving late

  /** The form is open, still waiting for the first read of the notes. */
  async function openWhileReading() {
    const first = server.hold(NOTES);
    open('/?contact=people-11');
    await first.arrived;
    await waitFor(() => expect(waits).not.toEqual([]));
    await oneSecondPasses();
    return first;
  }

  /** Holds every read that may follow a change: one change can ask more than once. */
  const holdNextReads = () => [1, 2, 3, 4].map(() => server.hold(NOTES));
  const answer = (reads: ReturnType<typeof holdNextReads>) => act(async () => { reads.forEach((read) => read.release()); });

  test('a note written meanwhile shows, and the form stays as it was', async () => {
    const first = await openWhileReading();
    const name = nameField();
    await type(name, 'Nome Digitado');
    const reads = holdNextReads();
    await write(NEW);
    await act(async () => { first.release(200, NOTHING); });
    await settle();
    expect(block()).not.toBeNull(); // the old answer is not taken for the list as it is now
    await onTop(LOADING);
    expect(nameField()).toBe(name);
    expect(name.value).toBe('Nome Digitado');
    await answer(reads);
    await onTop(NEW);
    expect(list().getByText(NEW)).toBeTruthy();
    expect(nameField()).toBe(name);
  });

  test('the same when trying again after a failure', async () => {
    const failing = server.hold(NOTES);
    open('/?contact=people-11');
    await failing.arrived;
    await act(async () => { failing.release(400); });
    await screen.findByText(FAILED);
    const retried = server.hold(NOTES);
    await click(list().getByRole('button', { name: 'Tentar de novo' }));
    await retried.arrived;
    await write(NEW);
    await act(async () => { retried.release(200, NOTHING); });
    await onTop(NEW);
    expect(list().getByText(NEW)).toBeTruthy();
  });

  test('a note undone meanwhile does not come back', async () => {
    const first = await openWhileReading();
    await write(NEW);
    await click(await screen.findByRole('button', { name: 'Desfazer', hidden: true }));
    await settle();
    // As the server answered between the note and "Desfazer".
    await act(async () => { first.release(200, { items: [{ id: 101, talkedOn: day(), text: NEW }], total: 1 }); });
    await settle();
    expect(screen.queryByText(NEW)).toBeNull();
    expect(block()).toBeNull();
    expect(list().getByText('Nenhuma conversa anotada ainda.')).toBeTruthy();
  });

  test('what is already on screen stays while it is read again', async () => {
    server.addNote(11, day(-20), OLD);
    await openSheet();
    const reads = holdNextReads();
    await write(NEW);
    await reads[0].arrived;
    await settle();
    expect(top().getByText(OLD)).toBeTruthy();
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(list().getByText(OLD)).toBeTruthy();
    await answer(reads);
    await onTop(NEW);
  });
});

test('N5: trying failed notes again keeps the form and what was typed', async () => {
  twoNotes();
  const first = server.hold(NOTES);
  open('/?contact=people-11');
  await first.arrived;
  await act(async () => { first.release(400); });
  const name = await screen.findByLabelText<HTMLInputElement>(/^Nome/); // no second to wait: the failure is an answer
  expect(top().getByText(FAILED)).toBeTruthy();
  await settle();
  expect(server.sent(NOTES)).toHaveLength(1); // opening the form does not try again by itself
  await type(name, 'Nome Digitado');

  const again = server.hold(NOTES);
  await click(list().getByRole('button', { name: 'Tentar de novo' }));
  await again.arrived;
  expect(nameField()).toBe(name);
  expect(name.value).toBe('Nome Digitado');
  await onTop(LOADING);
  await act(async () => { again.release(); });
  await onTop(NEW);
  expect(nameField()).toBe(name);
});

describe('N6: failing to reload', () => {
  async function reloadFails() {
    const notes = server.hold(NOTES);
    await returnToTab();
    await notes.arrived;
    await act(async () => { notes.release(400); });
    await onTop(FAILED);
  }

  test('the note on screen stays, with the warning under it', async () => {
    twoNotes();
    await openSheet();
    await reloadFails();
    expect(top().getByText(NEW)).toBeTruthy();
    expect(top().getByText(NEW).compareDocumentPosition(top().getByText(FAILED)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('where there was no note, the failure does not look like "no notes"', async () => {
    await openSheet();
    await settle();
    expect(block()).toBeNull();
    await reloadFails();
  });

  test('"Mostrar mais" failing says nothing about the last note', async () => {
    const first = server.hold(NOTES);
    open('/?contact=people-11');
    await first.arrived;
    await act(async () => { first.release(200, { items: [{ id: 1, talkedOn: day(-2), text: NEW }], total: 2 }); });
    await screen.findByLabelText(/^Nome/);
    const more = server.hold(NOTES);
    await button('Mostrar mais');
    await more.arrived;
    await act(async () => { more.release(400); });
    await list().findByRole('button', { name: 'Tentar de novo' });
    expect(top().queryByText(FAILED)).toBeNull();
  });
});

describe('N7: "Ler tudo"', () => {
  let lines: number; // how many lines the note takes, of which 3 fit
  let resized: Map<Element, () => void>;
  beforeEach(() => {
    lines = 5;
    resized = new Map();
    const note = (e: Element) => !!e.parentElement?.matches('[aria-labelledby="last-note-title"]') && e.tagName === 'P';
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) { return note(this) ? lines * 20 : 0; });
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return note(this) ? Math.min(lines, 3) * 20 : 0; });
    vi.stubGlobal('ResizeObserver', class {
      constructor(private run: () => void) {}
      observe(e: Element) { resized.set(e, this.run); }
      unobserve() {}
      disconnect() { for (const [e, run] of resized) if (run === this.run) resized.delete(e); }
    });
  });
  const toggle = (name: 'Ler tudo' | 'Recolher') => top().getByRole('button', { name });
  const resize = () => act(async () => { resized.forEach((run) => run()); });
  const clamped = () => getComputedStyle(top().getByText(NEW)).overflow === 'hidden';

  test('opens and closes the text, keeps the focus and saves nothing', async () => {
    twoNotes();
    await openSheet();
    const more = toggle('Ler tudo');
    expect(more.tagName).toBe('BUTTON');
    expect(more.getAttribute('type')).toBe('button');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(clamped()).toBe(true);
    await act(async () => { more.focus(); });
    await click(more);
    expect(toggle('Recolher')).toBe(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(clamped()).toBe(false);
    expect(document.activeElement).toBe(more);
    await click(more);
    expect(toggle('Ler tudo').getAttribute('aria-expanded')).toBe('false');
    expect(clamped()).toBe(true);
    await settle();
    expect(server.sent('PUT')).toEqual([]);
    expect(server.sent('POST')).toEqual([]);
  });

  test('is only offered when the text is cut, which is checked again when the width changes', async () => {
    lines = 3;
    twoNotes();
    await openSheet();
    expect(top().queryByRole('button')).toBeNull();
    lines = 4;
    await resize();
    expect(toggle('Ler tudo')).toBeTruthy();
    lines = 2;
    await resize();
    expect(top().queryByRole('button')).toBeNull();
  });

  test('another note starts closed', async () => {
    twoNotes();
    await openSheet();
    await click(toggle('Ler tudo'));
    server.addNote(11, day(), 'Anotada em outro aparelho.');
    await returnToTab();
    await onTop('Anotada em outro aparelho.');
    expect(toggle('Ler tudo').getAttribute('aria-expanded')).toBe('false');
  });
});

describe('N8: the session expires', () => {
  test('the same account returns to the note and to what was typed', async () => {
    twoNotes();
    await openSheet();
    const name = nameField();
    await type(name, 'Nome Digitado');
    await expireSession();
    await logIn(ANA);
    expect(nameField()).toBe(name);
    expect(name.value).toBe('Nome Digitado');
    await onTop(NEW);
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  const nothingOfAna = () => {
    expect(document.body.textContent).not.toMatch(new RegExp(`Cliente Alfa|${NEW}|${OLD}|Última anotação`));
    expect(server.requests.filter((r) => r.session === BENTO.id && r.path.startsWith('/api/people/11'))).toEqual([]);
  };

  test('another account sees and asks for nothing of the first one', async () => {
    twoNotes();
    await openSheet();
    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    nothingOfAna();
  });

  test('nor when the sheet was still waiting for the notes', async () => {
    twoNotes();
    const notes = server.hold(NOTES);
    open('/?contact=people-11');
    await notes.arrived;
    await waitFor(() => expect(waits).not.toEqual([]));
    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    await act(async () => { notes.release(); });
    await oneSecondPasses();
    await settle();
    nothingOfAna();
  });
});
