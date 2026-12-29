import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { formatDate } from './formats';
import { ANA, BENTO, day } from './test/fakeServer';
import {
  back, button, click, expireSession, leaveField, logIn, open, queryClient, returnToTab, server, settle, type, useFakeApp,
} from './test/screen';

// Correcting the text of a saved note, and no notes warning while a deleted contact's sheet closes.

useFakeApp();

const OLD = 'Pediu a tabela nova.';
const NEW = 'Ligar depois do dia 10.';
const TYPED = 'Ligar depois do dia 12.';
const ELSEWHERE = 'Ligar na sexta.';
const ROUTE = 'PUT /api/people/11/conversations/102';
const DONE = 'Anotação corrigida.';
const EMPTY = 'Escreva o que ficou combinado. Para tirar a anotação, use Apagar.';
const CHANGED = /Esta anotação mudou depois que você a abriu\. Salvar de novo troca o texto guardado pelo seu\. Texto guardado agora:/;
const GONE = 'Esta anotação não existe mais. Se quiser guardar o texto, copie e anote de novo.';
const OFFLINE = 'Sem conexão com o servidor. Tente de novo.';

const block = () => within(screen.getByRole('region', { name: 'Última anotação' }));
const list = () => within(screen.getByRole('region', { name: 'Conversas' }));
const dialog = () => within(screen.getByRole('dialog', { name: 'Corrigir anotação' }));
const noDialog = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Corrigir anotação' })).toBeNull());
const field = () => dialog().getByLabelText<HTMLTextAreaElement>('O que ficou combinado');
const save = () => dialog().getByRole<HTMLButtonElement>('button', { name: 'Salvar' });
const bodies = () => server.sent(ROUTE).map((r) => r.body);
/** The notes of contact 11, newest first, as the server holds them. */
const stored = () => [...server.notesOf(11)].sort((a, b) => b.id - a.id).map((n) => n.text);
const pencil = (date: string) => list().getByRole('button', { name: `Corrigir anotação de ${formatDate(date)}` });
/** Under an open sheet the message is hidden from screen readers (in the backlog), but can still be touched. */
const undo = async () => click(await screen.findByRole('button', { name: 'Desfazer', hidden: true }));
/** Waits out the closing animation of the message. */
const noUndo = () => waitFor(() => expect(screen.queryByRole('button', { name: 'Desfazer', hidden: true })).toBeNull());

/** The sheet of contact 11 with two notes: the old one is 101 and the new one is 102. */
async function openSheet() {
  server.addNote(11, day(-20), OLD);
  server.addNote(11, day(-2), NEW);
  open('/?contact=people-11');
  await screen.findByRole('button', { name: 'Excluir cadastro' });
  await list().findByText(NEW);
}
async function correct(date = day(-2)) {
  await click(pencil(date));
  await screen.findByRole('dialog', { name: 'Corrigir anotação' });
}
/** Opens the newest note and sends "text", holding the request. */
async function sendHeld(text = TYPED) {
  await openSheet();
  await correct();
  await type(field(), text);
  const held = server.hold(ROUTE);
  await click(save());
  await held.arrived;
  return held;
}
async function corrected(text = TYPED) {
  await openSheet();
  await correct();
  await type(field(), text);
  await click(save());
  await noDialog();
  await screen.findByText(DONE);
}

describe('C1: correcting', () => {
  test.each([['people', 11, 'people-11'], ['companies', 31, 'companies-31']])('%s: the newest note changes the list and the top, an old one only the list', async (kind, id, contact) => {
    const old = server.addNote(id, day(-20), OLD);
    const newest = server.addNote(id, day(-2), NEW);
    const before = { ...server.data[ANA.id][kind as 'people' | 'companies'][0] };
    open(`/?contact=${contact}`);
    await screen.findByRole('button', { name: 'Excluir cadastro' });
    await list().findByText(NEW);

    await correct();
    expect(dialog().getByText(`Conversa de ${formatDate(day(-2))}. Só o texto muda: a data, o último contato e o retorno ficam como estão.`)).toBeTruthy();
    expect(dialog().getByText('Não escreva informações de saúde.')).toBeTruthy();
    expect(field().value).toBe(NEW);
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(NEW.length);
    await type(field(), `\n  ${TYPED}  \n\n`);
    await click(save());
    await noDialog();

    await screen.findByText(DONE);
    await waitFor(() => expect(block().getByText(TYPED)).toBeTruthy());
    expect(list().getByText(TYPED)).toBeTruthy();
    expect(server.sent(`PUT /api/${kind}/${id}/conversations/${newest.id}`).map((r) => r.body)).toEqual([{ text: TYPED, shown: NEW }]);

    await settle(); // the dialog that closed is still going back in the history
    await correct(day(-20));
    await type(field(), ELSEWHERE);
    await click(save());
    await noDialog();
    await waitFor(() => expect(list().getByText(ELSEWHERE)).toBeTruthy());
    expect(block().getByText(TYPED)).toBeTruthy();
    expect(list().getAllByRole('listitem').map((li) => li.textContent)).toEqual([TYPED, ELSEWHERE].map((t) => expect.stringContaining(t)));
    expect(server.sent(`PUT /api/${kind}/${id}/conversations/${old.id}`).map((r) => r.body)).toEqual([{ text: ELSEWHERE, shown: OLD }]);
    expect(server.data[ANA.id][kind as 'people' | 'companies'][0]).toEqual(before);
  });

  test('the new text reaches the schedule', async () => {
    server.moveReturn(11, day());
    await openSheet(); // over the schedule
    const asked = () => server.sent('GET /api/schedule').length;
    const before = asked();
    await correct();
    await type(field(), TYPED);
    await click(save());
    await noDialog();
    await waitFor(() => expect(asked()).toBeGreaterThan(before));
  });
});

test('C2: what is typed in the sheet and not saved stays, and correcting does not send the form', async () => {
  await openSheet();
  const name = screen.getByLabelText<HTMLInputElement>(/^Nome/);
  const formSave = server.hold('PUT /api/people/11');
  await act(async () => { name.focus(); });
  await type(name, 'Cliente Alfa Editado');
  await leaveField(name);
  await formSave.arrived;
  await act(async () => { formSave.release(500); });
  await screen.findByText('Algo deu errado. Tente de novo.');
  const formSaves = () => server.sent('PUT /api/people/11').filter((r) => r.path === '/api/people/11');

  await correct();
  await type(field(), TYPED);
  await click(save());
  await noDialog();
  await screen.findByText(DONE);
  await undo();
  await waitFor(() => expect(list().getByText(NEW)).toBeTruthy());
  await settle();

  expect(formSaves()).toHaveLength(1); // only the one that failed
  expect(name.value).toBe('Cliente Alfa Editado');
});

describe('C3: nothing is sent', () => {
  test.each([['an empty text', '', EMPTY], ['only spaces', '  \n ', EMPTY], ['501 characters', 'a'.repeat(501), 'Use até 500 caracteres. 501 de 500.']])('with %s', async (_, text, error) => {
    await openSheet();
    await correct();
    await type(field(), text);
    await click(save());
    expect(dialog().getByText(error)).toBeTruthy();
    expect(field().getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(field()));
    await settle();
    expect(server.sent(ROUTE)).toEqual([]);
  });

  test('with the same text, with or without spaces at the ends', async () => {
    await openSheet();
    await correct();
    expect(save().disabled).toBe(true);
    await type(field(), `  ${NEW}\n`);
    expect(save().disabled).toBe(true);
    await act(async () => { fireEvent.submit(field().closest('form')!); });
    await settle();
    expect(server.sent('PUT')).toEqual([]);
  });

  test('500 characters are accepted', async () => {
    await openSheet();
    await correct();
    await type(field(), ` ${'a'.repeat(500)} `);
    expect(dialog().getByText('Não escreva informações de saúde. 500 de 500.')).toBeTruthy();
    await click(save());
    await noDialog();
    expect(stored()[0]).toBe('a'.repeat(500));
  });

  test('touching outside keeps a change, and closes without one', async () => {
    const outside = async () => {
      const container = screen.getByRole('dialog', { name: 'Corrigir anotação' }).closest('.MuiDialog-container')!;
      await act(async () => { fireEvent.mouseDown(container); fireEvent.click(container); });
      await settle();
    };
    await openSheet();
    await correct();
    await type(field(), TYPED);
    await outside();
    expect(field().value).toBe(TYPED);
    await type(field(), NEW);
    await outside();
    await noDialog();
  });

  test.each([
    ['"Cancelar"', () => click(dialog().getByRole('button', { name: 'Cancelar' }))],
    ['Escape', () => act(async () => { fireEvent.keyDown(screen.getByRole('dialog', { name: 'Corrigir anotação' }), { key: 'Escape' }); })],
    ['the Back button', back],
  ])('%s discards the change and closes only the dialog', async (_, leave) => {
    await openSheet();
    await correct();
    await type(field(), TYPED);
    await leave();
    await noDialog();
    expect(screen.getByRole('button', { name: 'Excluir cadastro' })).toBeTruthy();
    expect(server.sent(ROUTE)).toEqual([]);
    await settle();
    await correct();
    expect(field().value).toBe(NEW);
  });
});

test('C4: a change made elsewhere is told, even after the list reloaded, and saving again replaces it', async () => {
  await openSheet();
  await correct();
  await type(field(), TYPED);
  server.changeNote(11, 102, ELSEWHERE);
  await returnToTab();
  await screen.findByText(ELSEWHERE, { selector: 'li p' }); // the list behind the dialog
  await click(save());

  const warning = await dialog().findByRole('alert');
  expect(warning.textContent).toMatch(CHANGED);
  expect(within(warning).getByText(ELSEWHERE)).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(warning));
  expect(field().value).toBe(TYPED);
  expect(stored()[0]).toBe(ELSEWHERE);
  expect(bodies()).toEqual([{ text: TYPED, shown: NEW }]);

  await click(save());
  await noDialog();
  await screen.findByText(DONE);
  expect(bodies().at(-1)).toEqual({ text: TYPED, shown: ELSEWHERE });
  await undo();
  await waitFor(() => expect(stored()[0]).toBe(ELSEWHERE));
});

describe('C5: erased elsewhere', () => {
  async function savingAnErasedNote() {
    await openSheet();
    await correct();
    await type(field(), TYPED);
    server.removeNote(11, 102);
    await click(save());
    await dialog().findByText(GONE);
  }

  test('says so, keeps the text and does not create it again', async () => {
    await savingAnErasedNote();
    expect(field().value).toBe(TYPED);
    expect(save().disabled).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(dialog().getByRole('alert')));
    await waitFor(() => expect(screen.queryByText(NEW)).toBeNull()); // gone from the list too
    expect(stored()).toEqual([OLD]);
  });

  test.each([
    ['"Cancelar"', () => click(dialog().getByRole('button', { name: 'Cancelar' }))],
    ['the Back button', back],
  ])('closed with %s, the focus goes to "Conversas"', async (_, leave) => {
    await savingAnErasedNote();
    await waitFor(() => expect(screen.queryByText(NEW)).toBeNull());
    await leave();
    await noDialog();
    await waitFor(() => expect(document.activeElement).toBe(list().getByRole('heading', { name: 'Conversas' })));
  });
});

describe('C6: "Desfazer"', () => {
  test('brings the previous text back', async () => {
    await corrected();
    await undo();
    await waitFor(() => expect(list().getByText(NEW)).toBeTruthy());
    expect(bodies().at(-1)).toEqual({ text: NEW, shown: TYPED });
    expect(stored()).toEqual([NEW, OLD]);
    await noUndo();
  });

  test.each([
    ['changed again', () => server.changeNote(11, 102, ELSEWHERE), 'A anotação mudou de novo e foi mantida como está.', [ELSEWHERE, OLD]],
    ['erased', () => server.removeNote(11, 102), 'Esta anotação já foi apagada.', [OLD]],
  ])('keeps a note %s', async (_, elsewhere, message, texts) => {
    await corrected();
    elsewhere();
    await undo();
    await screen.findByText(message);
    await noUndo();
    expect(stored()).toEqual(texts);
  });

  test.each([['no answer', 'lost', OFFLINE], ['a failure of the server', 500, 'Algo deu errado. Tente de novo.']] as const)('is offered again after %s', async (_, failure, message) => {
    await corrected();
    const held = server.hold(ROUTE);
    await undo();
    await held.arrived;
    await act(async () => { held.release(failure); });
    await screen.findByText(message);
    await undo();
    await waitFor(() => expect(list().getByText(NEW)).toBeTruthy());
    await settle();
    expect(server.sent(ROUTE)).toHaveLength(3);
    expect(stored()).toEqual([NEW, OLD]);
  });
});

describe('C7: after a lost answer', () => {
  async function lost() {
    const held = await sendHeld();
    await act(async () => { held.release('lost'); });
    await dialog().findByText(OFFLINE);
    expect(field().value).toBe(TYPED);
    expect(stored()[0]).toBe(TYPED);
    await screen.findByText(TYPED, { selector: 'li p' }); // the list behind already has it
  }

  test('saving the same text works, and "Desfazer" goes back to the original', async () => {
    await lost();
    await click(save());
    await noDialog();
    await screen.findByText(DONE);
    await undo();
    await waitFor(() => expect(stored()[0]).toBe(NEW));
  });

  test('the original text can be sent again', async () => {
    await lost();
    await type(field(), NEW);
    expect(save().disabled).toBe(false);
    await click(save());
    // The stored text is no longer the one shown: it is told, and the next save replaces it.
    await dialog().findByText(CHANGED);
    await click(save());
    await noDialog();
    expect(stored()[0]).toBe(NEW);
  });
});

describe('C8: closed with the Back button while saving', () => {
  async function leaveWhileSaving() {
    const held = await sendHeld();
    await back();
    await noDialog();
    expect(screen.getByRole('button', { name: 'Excluir cadastro' })).toBeTruthy(); // only the dialog closed
    return held;
  }
  const failed = (reason: string) => `A anotação de ${formatDate(day(-2))} não foi corrigida. ${reason}`;

  test('a success shows the usual message', async () => {
    const held = await leaveWhileSaving();
    await act(async () => { held.release(); });
    await screen.findByText(DONE);
    await screen.findByRole('button', { name: 'Desfazer', hidden: true });
    await waitFor(() => expect(list().getByText(TYPED)).toBeTruthy());
  });

  test.each([
    ['of another kind', () => {}, 429, failed('Foram muitas tentativas. Espere alguns minutos e tente de novo.')],
    ['because it changed', () => server.changeNote(11, 102, ELSEWHERE), undefined, failed('Ela mudou em outra tela.')],
    ['because it was erased', () => server.removeNote(11, 102), undefined, failed('Ela foi apagada.')],
    ['without confirmation', () => {}, 500, `Não deu para confirmar se a anotação de ${formatDate(day(-2))} foi corrigida. Confira em Conversas.`],
  ])('a failure %s is told', async (_, elsewhere, status, message) => {
    const held = await leaveWhileSaving();
    elsewhere();
    await act(async () => { held.release(status); });
    await screen.findByText(message);
  });
});

describe('C9: the session and the account', () => {
  async function sessionEndsOnSaving() {
    await openSheet();
    await correct();
    await type(field(), TYPED);
    server.expire();
    await click(save());
    await screen.findByLabelText('Entrar de novo');
  }
  const nothingFor = (broker: number) => {
    expect(server.requests.filter((r) => r.session === broker && r.path.startsWith('/api/people/11'))).toEqual([]);
    expect(document.body.textContent).not.toMatch(new RegExp(`${NEW}|${TYPED}|${OLD}|anotação`, 'i'));
  };

  test('the same account logs in, finds what was typed and saves', async () => {
    await sessionEndsOnSaving();
    await logIn(ANA);
    expect(field().value).toBe(TYPED);
    await click(save());
    await noDialog();
    expect(stored()[0]).toBe(TYPED);
  });

  test('another account logs in: nothing is shown or sent', async () => {
    await sessionEndsOnSaving();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    await noDialog();
    nothingFor(BENTO.id);
  });

  test('nothing is sent once the tab is of another account, even before the screen is drawn again', async () => {
    await openSheet();
    await correct();
    await type(field(), TYPED);
    const saveButton = save();
    await act(async () => {
      queryClient.setQueryData(['me'], BENTO);
      fireEvent.click(saveButton);
    });
    await settle();
    expect(server.sent(ROUTE)).toEqual([]);
  });

  test('nor is "Desfazer"', async () => {
    await corrected();
    const offered = await screen.findByRole('button', { name: 'Desfazer', hidden: true });
    await act(async () => {
      queryClient.setQueryData(['me'], BENTO);
      fireEvent.click(offered);
    });
    await settle();
    expect(server.sent(ROUTE)).toHaveLength(1);
  });

  test('a failure that arrives after another account took the tab is not told', async () => {
    const held = await sendHeld();
    await back();
    await noDialog();
    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    await act(async () => { held.release(500); });
    await settle();
    expect(document.body.textContent).not.toContain('anotação');
  });
});

// Item 2: deleting a contact.
describe('C10: deleting the contact', () => {
  const WARNINGS = /não carregou|Cadastro não encontrado|Carregando a última anotação/;

  test.each([
    ['with notes', 'people', 11, 'Cliente Alfa', true],
    ['without notes', 'people', 11, 'Cliente Alfa', false],
    ['of a company', 'companies', 31, 'Padaria Inventada', true],
  ])('%s: no warning while the sheet closes', async (_, kind, id, name, hasNote) => {
    if (hasNote) server.addNote(id, day(-2), NEW);
    open(kind === 'people' ? '/pessoas' : '/empresas');
    await click(await screen.findByText(name));
    await screen.findByRole('button', { name: 'Excluir cadastro' });
    await settle();
    await button('Excluir cadastro');
    const confirm = within(await screen.findByRole('dialog', { name: new RegExp(`^Excluir ${name}`) }));
    // The sheet cannot leave, so what it shows meanwhile is checked without racing its animation.
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    const notes = server.hold(`GET /api/${kind}/${id}/conversations`);
    await click(confirm.getByRole('button', { name: 'Excluir' }));
    await notes.arrived;
    await act(async () => { notes.release(404); });
    await settle();

    expect(screen.getByRole('button', { name: 'Excluir cadastro', hidden: true })).toBeTruthy(); // still there
    expect(queryClient.getQueryState(['conversations', kind, id])?.status).toBe('error');
    expect(document.body.textContent).not.toMatch(WARNINGS);
    expect(screen.queryByRole('button', { name: 'Tentar de novo', hidden: true })).toBeNull();
    expect(screen.queryByText('Última anotação') !== null).toBe(hasNote);

    go.mockRestore();
    window.dispatchEvent(new PopStateEvent('popstate')); // ends the "going back" that never happened
  });
});
