import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { formatDate } from './formats';
import { ANA, BENTO, day, MONTHS } from './test/fakeServer';
import {
  back, button, click, expireSession, leaveField, logIn, open, queryClient, server, settle, type, useFakeApp,
} from './test/screen';

// Moving or cancelling the return without recording a talk ("Adiar", "Mudar retorno").

useFakeApp();
afterEach(() => { vi.useRealTimers(); });

const NAME = 'Cliente Alfa';
const DONE = 'Tudo em dia. Nada pendente para hoje.';
const ROUTE = 'PUT /api/people/11/return';
const UNDO = 'POST /api/people/11/return/undo';

const ana = () => server.data[ANA.id].people[0];
const movedTo = (date: string) => `${NAME}: retorno em ${formatDate(date)}`;
const dialog = () => within(screen.getByRole('dialog', { name: 'Quando falar de novo?' }));
const noDialog = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Quando falar de novo?' })).toBeNull());
const bodies = (start: string) => server.sent(start).map((r) => r.body);
const tomorrow = () => click(dialog().getByRole('button', { name: /^Amanhã, / }));
const dialogButton = (name: string) => dialog().getByRole<HTMLButtonElement>('button', { name });
const item = () => screen.queryByRole('button', { name: /^Abrir ficha de Cliente Alfa/ });
/** Under an open sheet the message is hidden from screen readers (in the backlog), but can still be touched. */
const undoUnderSheet = async () => click(await screen.findByRole('button', { name: 'Desfazer', hidden: true }));

async function postpone() {
  await button(`Adiar ${NAME}`);
  await screen.findByRole('dialog', { name: 'Quando falar de novo?' });
}
/** The sheet of Ana's contact, over the schedule. */
async function openSheet() {
  open('/?contact=people-11');
  await screen.findByDisplayValue(NAME);
}
async function openDialogFromSheet(name: 'Mudar retorno' | 'Marcar retorno') {
  await button(name);
  await screen.findByRole('dialog', { name: 'Quando falar de novo?' });
}
const dateInput = () => screen.getByRole('dialog', { name: 'Quando falar de novo?' }).querySelector('input')!;
/** A whole date, as when pasted into the field. */
const typeDate = (text: string) => type(dateInput(), text);
/** Only the day of a date, as when typing is left half way. */
async function typeDayOnly() {
  const section = dialog().getByRole('spinbutton', { name: 'Dia' });
  await act(async () => { section.focus(); });
  await act(async () => { fireEvent.input(section, { target: { textContent: '1' } }); });
  await act(async () => { fireEvent.keyUp(section, { key: '1' }); });
}

test('R1: overdue by the interval, "Adiar" and "Amanhã" move it out of today, with no talk recorded', async () => {
  open('/');
  await postpone();
  const { lastContact } = ana();
  expect(dialog().getByText('Não registra conversa. O último contato não muda.')).toBeTruthy();
  expect(dialog().queryByText(/Retorno atual/)).toBeNull();
  expect(dialog().queryByRole('button', { name: 'Cancelar o retorno' })).toBeNull();
  await tomorrow();

  await screen.findByText(movedTo(day(1)));
  await noDialog();
  await screen.findByText(DONE);
  expect(bodies(ROUTE)).toEqual([{ returnDate: day(1), shown: null }]);
  expect(server.sent('POST /api/people')).toEqual([]);
  expect(ana()).toMatchObject({ returnDate: day(1), lastContact });
  // Only an open sheet is kept up to date: nothing is left behind to open the next one with old data.
  expect(queryClient.getQueryData(['contact', 'people', 11])).toBeUndefined();

  await click(screen.getByRole('tab', { name: 'Mês' }));
  if (!dayjs(day(1)).isSame(day(), 'month')) await button('Próximo mês');
  await button(new RegExp(`^${formatDate(day(1))}, 1 tarefa`));
  await screen.findByRole('button', { name: `Adiar ${NAME}` });
  expect(item()!.getAttribute('aria-label')).toContain('Retorno marcado');
});

test('R2: an overdue return is moved, and "Desfazer" brings the past date back', async () => {
  server.moveReturn(11, day(-5));
  open('/');
  await screen.findByRole('button', { name: `Adiar ${NAME}` });
  expect(item()).toBeTruthy();
  await postpone();
  expect(screen.getByText('Retorno atrasado há 5 dias')).toBeTruthy();
  expect(dialog().getByText(`Retorno atual: ${formatDate(day(-5))}`)).toBeTruthy();
  await tomorrow();
  await screen.findByText(DONE);

  await button('Desfazer');
  await screen.findByText('Retorno atrasado há 5 dias');
  expect(bodies(UNDO)).toEqual([{ returnDate: day(-5), shown: day(1) }]);
  expect(ana().returnDate).toBe(day(-5));
});

describe('R3: cancelling the return', () => {
  test('goes back to counting by the interval, and "Desfazer" marks it again', async () => {
    Object.assign(ana(), { lastContact: day(-10) });
    server.moveReturn(11, day(5));
    const next = dayjs(day(-10)).add(MONTHS, 'month').format('YYYY-MM-DD');
    await openSheet();
    await openDialogFromSheet('Mudar retorno');
    expect(dialog().getByText('O próximo contato volta a ser contado pelo último contato e já pode estar atrasado.')).toBeTruthy();
    await click(dialogButton('Cancelar o retorno'));

    await screen.findByText(`${NAME}: retorno cancelado. Próximo contato em ${formatDate(next)}`);
    await screen.findByText(`Próximo contato em ${formatDate(next)}`);
    expect(bodies(ROUTE)).toEqual([{ returnDate: null, shown: day(5) }]);
    await screen.findByRole('button', { name: 'Marcar retorno' });

    await undoUnderSheet();
    await screen.findByText(`Retorno marcado em ${formatDate(day(5))}`);
    expect(ana().returnDate).toBe(day(5));
  });

  test('keeps in "Atrasados" who is already past the interval', async () => {
    server.moveReturn(11, day());
    const late = dayjs(day()).diff(dayjs(ana().lastContact).add(MONTHS, 'month'), 'day');
    open('/');
    await postpone();
    await click(dialogButton('Cancelar o retorno'));

    await screen.findByText(`${NAME}: retorno cancelado. Atrasado há ${late} dias`);
    await screen.findByText(`Atrasado há ${late} dias`);
    expect(screen.getByRole('heading', { name: /^Atrasados/ })).toBeTruthy();
  });
});

test('R4: an incomplete date or one out of the limits shows on the field, and nothing is sent', async () => {
  open('/');
  await postpone();
  expect(dialogButton('Salvar').disabled).toBe(true);

  await typeDayOnly();
  await click(dialogButton('Salvar'));
  expect(dialog().getByText('Informe dia, mês e ano.')).toBeTruthy();
  // Focus goes to the field with the error.
  await waitFor(() => expect(document.activeElement).toBe(dialog().getByRole('spinbutton', { name: 'Dia' })));

  await typeDate(dayjs().subtract(1, 'day').format('DD/MM/YYYY'));
  await click(dialogButton('Salvar'));
  expect(dialog().getByText('Escolha um dia de hoje em diante.')).toBeTruthy();

  await typeDate(dayjs().add(2, 'year').add(1, 'day').format('DD/MM/YYYY'));
  await click(dialogButton('Salvar'));
  expect(dialog().getByText('Escolha um dia até dois anos à frente.')).toBeTruthy();
  expect(server.sent(ROUTE)).toEqual([]);

  // Touching outside does not throw the typed date away.
  const outside = document.querySelector('.MuiDialog-container')!;
  await act(async () => { fireEvent.mouseDown(outside); fireEvent.click(outside); });
  await settle();
  expect(dialog().getByText('Escolha um dia até dois anos à frente.')).toBeTruthy();

  const chosen = dayjs().add(10, 'day');
  await typeDate(chosen.format('DD/MM/YYYY'));
  await click(dialogButton('Salvar'));
  await screen.findByText(movedTo(chosen.format('YYYY-MM-DD')));
  expect(bodies(ROUTE)).toEqual([{ returnDate: chosen.format('YYYY-MM-DD'), shown: null }]);
});

test('"Salvar" on a field emptied after some typing does not cancel the return', async () => {
  server.moveReturn(11, day());
  open('/');
  await postpone();
  await typeDayOnly();
  // Emptied without a "keyup", as by cutting the text with the mouse.
  await act(async () => { fireEvent.input(dialog().getByRole('spinbutton', { name: 'Dia' }), { target: { textContent: '' } }); });
  await click(dialogButton('Salvar'));
  await settle();

  expect(server.sent(ROUTE)).toEqual([]);
  expect(ana().returnDate).toBe(day());
  expect(dialog().getByText('Informe dia, mês e ano.')).toBeTruthy();
});

test('R5: after a lost response, the same choice works and "Desfazer" goes back to the original', async () => {
  const lost = server.hold(ROUTE);
  open('/');
  await postpone();
  await tomorrow();
  await lost.arrived;
  await act(async () => { lost.release('lost'); });

  await screen.findByText('Sem conexão com o servidor. Tente de novo.');
  await screen.findByText(DONE); // reloaded behind the dialog: it was stored
  await tomorrow();
  await screen.findByText(movedTo(day(1)));
  await noDialog();

  await button('Desfazer');
  await screen.findByRole('button', { name: `Adiar ${NAME}` });
  expect(bodies(UNDO)).toEqual([{ returnDate: null, shown: day(1) }]);
  expect(ana().returnDate).toBeNull();
});

describe('R6: the return changed on another screen', () => {
  test('says what it is now, stores nothing, and choosing again saves', async () => {
    open('/');
    await postpone();
    server.moveReturn(11, day(7));
    await tomorrow();

    await screen.findByText(`O retorno mudou em outra tela. Agora é ${formatDate(day(7))}.`);
    expect(ana().returnDate).toBe(day(7));
    expect(dialog().getByText(`Retorno atual: ${formatDate(day(7))}`)).toBeTruthy();

    await tomorrow();
    await screen.findByText(movedTo(day(1)));
    expect(bodies(ROUTE).at(-1)).toEqual({ returnDate: day(1), shown: day(7) });
    await button('Desfazer');
    await waitFor(() => expect(ana().returnDate).toBe(day(7)));
  });

  test('says when there is no return anymore', async () => {
    server.moveReturn(11, day());
    open('/');
    await postpone();
    server.moveReturn(11, null);
    await tomorrow();

    await screen.findByText('O retorno mudou em outra tela. Agora não há retorno.');
    expect(ana().returnDate).toBeNull();
    expect(dialog().queryByRole('button', { name: 'Cancelar o retorno' })).toBeNull();
  });
});

describe('R7: "Desfazer"', () => {
  async function postponed() {
    open('/');
    await postpone();
    await tomorrow();
    await screen.findByText(movedTo(day(1)));
    await noDialog();
  }

  test('keeps a change made on another screen', async () => {
    await postponed();
    server.moveReturn(11, day(9));
    await button('Desfazer');

    await screen.findByText(`O retorno de ${NAME} mudou em outra tela e foi mantido.`);
    await settle();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    expect(ana().returnDate).toBe(day(9));
  });

  test.each([['no answer', 'lost'], ['a failure of the server', 500]] as const)('is offered again after %s', async (_, failure) => {
    await postponed();
    const undo = server.hold(UNDO);
    await button('Desfazer');
    await undo.arrived;
    await act(async () => { undo.release(failure); });
    await screen.findByText(failure === 'lost' ? 'Sem conexão com o servidor. Tente de novo.' : 'Algo deu errado. Tente de novo.');

    await button('Desfazer');
    await screen.findByRole('button', { name: `Adiar ${NAME}` });
    expect(ana().returnDate).toBeNull();
    expect(server.sent(UNDO)).toHaveLength(2);
  });
});

test('R8: what is typed in the sheet and not saved stays, and moving the return does not send the form', async () => {
  const save = server.hold('PUT /api/people/11');
  await openSheet();
  const name = screen.getByLabelText<HTMLInputElement>(/^Nome/);
  await act(async () => { name.focus(); });
  await type(name, 'Cliente Alfa Editado');
  await leaveField(name);
  await save.arrived;
  await act(async () => { save.release(500); });
  await screen.findByText('Algo deu errado. Tente de novo.');
  const formSaves = () => server.sent('PUT /api/people/11').filter((r) => r.path === '/api/people/11');

  await openDialogFromSheet('Marcar retorno');
  await typeDate(dayjs(day(1)).format('DD/MM/YYYY'));
  await click(dialogButton('Salvar'));
  await screen.findByText(`Retorno marcado em ${formatDate(day(1))}`);
  await noDialog();
  expect(screen.getByRole('button', { name: 'Mudar retorno' })).toBeTruthy();
  expect(screen.getByText('Há um retorno marcado. O próximo contato é no dia dele.')).toBeTruthy();

  await undoUnderSheet();
  await screen.findByRole('button', { name: 'Marcar retorno' });
  await screen.findByText('O próximo lembrete é contado a partir desta data.');
  await settle();

  expect(name.value).toBe('Cliente Alfa Editado');
  expect(formSaves()).toHaveLength(1); // only the one that failed
  expect(screen.queryByText(/alterado em outra tela/)).toBeNull();
});

describe('R9: the session ends with the dialog open', () => {
  async function sessionEndsOnSaving() {
    open('/');
    await postpone();
    server.expire();
    await tomorrow();
    await screen.findByLabelText('Entrar de novo');
  }

  test('the same account logs in, the dialog is still there and saves', async () => {
    await sessionEndsOnSaving();
    await logIn(ANA);
    await tomorrow();

    await screen.findByText(movedTo(day(1)));
    expect(ana().returnDate).toBe(day(1));
  });

  test('another account logs in: the dialog goes away and nothing is sent', async () => {
    await sessionEndsOnSaving();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');

    await noDialog();
    expect(server.requests.filter((r) => r.session === BENTO.id && r.path.includes('/return'))).toEqual([]);
    expect(document.body.textContent).not.toContain(NAME);
  });

  test('nothing is sent once the tab is of another account, even before the screen is drawn again', async () => {
    open('/');
    await postpone();
    const choice = dialog().getByRole('button', { name: /^Amanhã, / });
    await act(async () => {
      queryClient.setQueryData(['me'], BENTO);
      fireEvent.click(choice);
    });
    await settle();
    expect(server.sent(ROUTE)).toEqual([]);
  });

  test('nor is "Desfazer"', async () => {
    open('/');
    await postpone();
    await tomorrow();
    const undo = await screen.findByRole('button', { name: 'Desfazer' });
    await act(async () => {
      queryClient.setQueryData(['me'], BENTO);
      fireEvent.click(undo);
    });
    await settle();
    expect(server.sent(UNDO)).toEqual([]);
  });

  test('a failure that arrives after another account took the tab is not told', async () => {
    const save = server.hold(ROUTE);
    open('/');
    await postpone();
    await tomorrow();
    await save.arrived;
    await back();
    await noDialog();
    await expireSession();
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');
    await act(async () => { save.release(500); });
    await settle();

    expect(screen.queryByText(/retorno de/)).toBeNull();
  });
});

describe('R10: who has "Adiar"', () => {
  test('on another day, only who has a return marked for it; a birthday never', async () => {
    Object.assign(ana(), { birthDate: dayjs().format('DD/MM') });
    server.moveReturn(11, day(1));
    server.data[ANA.id].people.push({ ...ana(), id: 12, name: 'Cliente Gama', birthDate: null, returnDate: null, nextContact: day(1) });
    open('/');
    await screen.findByRole('heading', { name: /^Aniversários/ }); // Ana's birthday, and nothing else today
    expect(screen.queryByRole('button', { name: /^Adiar/ })).toBeNull();

    await click(screen.getByRole('tab', { name: 'Mês' }));
    if (!dayjs(day(1)).isSame(day(), 'month')) await button('Próximo mês');
    await button(new RegExp(`^${formatDate(day(1))}, 2 tarefa`));
    await screen.findByRole('button', { name: `Adiar ${NAME}` });
    expect(screen.getByRole('button', { name: 'Falei hoje com Cliente Gama' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Adiar Cliente Gama' })).toBeNull();
  });
});

describe('the choices of the dialog', () => {
  // Only the date is made up: the clock still runs.
  const on = (date: string) => vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${date}T12:00:00`) });

  test('"Segunda" is the next Monday, and the current return is off', async () => {
    on('2026-12-30'); // a Wednesday
    server.moveReturn(11, '2026-12-31');
    await openSheet();
    await openDialogFromSheet('Mudar retorno');

    expect(dialogButton('Amanhã, 31/12').disabled).toBe(true);
    expect(dialogButton('Segunda, 04/01').disabled).toBe(false);
    await click(dialogButton('Segunda, 04/01'));
    await waitFor(() => expect(bodies(ROUTE)).toEqual([{ returnDate: '2027-01-04', shown: '2026-12-31' }]));
  });

  test('"Segunda" is left out when it is tomorrow', async () => {
    on('2027-01-03'); // a Sunday
    server.moveReturn(11, '2027-01-03'); // due on that day: the data was created with the real date
    open('/');
    await postpone();
    expect(dialog().getByRole('button', { name: 'Amanhã, 04/01' })).toBeTruthy();
    expect(dialog().queryByRole('button', { name: /^Segunda/ })).toBeNull();
  });

  test.each([
    ['"Voltar"', () => click(dialogButton('Voltar'))],
    ['Escape', () => act(async () => { fireEvent.keyDown(screen.getByRole('dialog', { name: 'Quando falar de novo?' }), { key: 'Escape' }); })],
    ['the Back button', back],
  ])('%s closes without changing anything, and only the dialog', async (_, leave) => {
    await openSheet();
    await openDialogFromSheet('Marcar retorno');
    await leave();
    await noDialog();

    expect(screen.getByDisplayValue(NAME)).toBeTruthy(); // the sheet stays
    expect(server.sent(ROUTE)).toEqual([]);
  });
});

describe('closed with the Back button while saving', () => {
  async function leaveWhileSaving() {
    const save = server.hold(ROUTE);
    open('/');
    await postpone();
    await tomorrow();
    await save.arrived;
    await back();
    await noDialog();
    return save;
  }

  test('a success shows the usual message', async () => {
    const save = await leaveWhileSaving();
    await act(async () => { save.release(); });
    await screen.findByText(movedTo(day(1)));
    await screen.findByRole('button', { name: 'Desfazer' });
  });

  test('a sure failure says it was not changed, and why', async () => {
    const save = await leaveWhileSaving();
    await act(async () => { save.release(429); });
    await screen.findByText(`O retorno de ${NAME} não foi mudado. Foram muitas tentativas. Espere alguns minutos e tente de novo.`);
  });

  test('an unsure failure asks to check the contact', async () => {
    const save = await leaveWhileSaving();
    await act(async () => { save.release(500); });
    await screen.findByText(`Não deu para confirmar se o retorno de ${NAME} foi mudado. Confira na ficha.`);
  });
});
