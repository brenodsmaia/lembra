import { useQueryClient } from '@tanstack/react-query';
import { api, type Kind } from '../api';
import { formatDate } from '../formats';
import { useToast } from './Toasts';

/** A full name can have 120 letters; the message stays short and still says who it is about. */
const shorten = (name: string) => (name.length > 28 ? `${name.slice(0, 27).trimEnd()}…` : name);

/** Actions used by more than one screen. The schedule and the lists reload after each one. */
export function useActions() {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const reload = () => queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });

  /** Returns false if the action failed (the user has already been told). */
  async function run(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');
      void reload(); // not awaited: offline, this only finishes when the connection comes back
      return false;
    }
    await reload();
    return true;
  }

  const changeLastContact = (kind: Kind, id: number, name: string, previousDate: string, date: string) => run(async () => {
    const c = await api.logContact(kind, id, date);
    showToast(`${shorten(name)}: próximo contato em ${formatDate(c.nextContact)}`,
      () => run(() => api.logContact(kind, id, previousDate)));
  });
  const congratulate = (kind: Kind, id: number, name: string) => run(async () => {
    await api.congratulate(kind, id);
    showToast(`${shorten(name)}: parabéns registrado.`, () => run(() => api.undoCongratulations(kind, id)));
  });
  return { run, reload, changeLastContact, congratulate };
}
