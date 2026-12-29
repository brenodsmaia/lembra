import { screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { ANA, BENTO, PASSWORD } from './test/fakeServer';
import { click, expireSession, logIn, open, queryClient, server, settle, type, useFakeApp } from './test/screen';

// Another account logs in over the screens of the previous one.

useFakeApp();

describe('the sheet of the previous account', () => {
  test.each([
    ['people', 11, 'Cliente Alfa', /^Nome/],
    ['companies', 31, 'Padaria Inventada', /^Nome fantasia/],
  ])('%s: asks and sends nothing, even if drawn again while the accounts are swapped', async (kind, id, name, label) => {
    // The sheet draws itself again when its one second for the notes passes. Here a test decides when that is.
    const waits: (() => void)[] = [];
    const next = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', (run: () => void, ms?: number, ...args: []) => {
      if (ms !== 1000) return next(run, ms, ...args);
      waits.push(run);
      return 0;
    });
    open(`/?contact=${kind}-${id}`);
    await screen.findByDisplayValue(name);
    await settle();
    expect(waits).not.toEqual([]);
    await type(screen.getByLabelText(label), 'Nome Ainda Não Salvo');
    await expireSession();

    // The worst moment: right after the data of the previous account is thrown away.
    const remove = queryClient.removeQueries.bind(queryClient);
    const removed = vi.spyOn(queryClient, 'removeQueries').mockImplementation((filters) => {
      remove(filters);
      waits.forEach((run) => run());
    });
    await logIn(BENTO);
    await screen.findByText('Cliente Beta');

    expect(removed).toHaveBeenCalled();
    expect(server.requests.filter((r) => r.session === BENTO.id && r.path.startsWith(`/api/${kind}/${id}`))).toEqual([]);
    expect(screen.queryByDisplayValue('Nome Ainda Não Salvo')).toBeNull();
  });
});

test('a link to a sheet still opens it after its own account logs in', async () => {
  server.expire();
  open('/?contact=people-11');
  const email = await screen.findByLabelText('E-mail');
  await type(email, ANA.email);
  await type(screen.getByLabelText('Senha'), PASSWORD);
  await click(within(email.closest('form')!).getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByDisplayValue('Cliente Alfa')).toBeTruthy();
});
