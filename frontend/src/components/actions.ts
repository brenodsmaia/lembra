import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { api, ApiError, type Contact, type Kind, type Previous } from '../api';
import { formatDate } from '../formats';
import { useToast } from './Toasts';

/** A full name can have 120 letters; the message stays short and still says who it is about. */
const shorten = (name: string) => (name.length > 28 ? `${name.slice(0, 27).trimEnd()}…` : name);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');

/** What the "Anotar conversa" dialog is opened with. */
export type NoteRequest = {
  kind: Kind; id: number; name: string;
  returnDate: string | null; // what the date field starts with
  previous?: Previous; // opened from the message after "Falei hoje": "Desfazer" goes back to before that tap
  offer?: string; // that message, shown again if the dialog is cancelled
};
/** Opens the dialog. It lives in the app shell, because the item that asked for it may leave the screen. */
export const NoteContext = createContext<(request: NoteRequest) => void>(() => {});
/** False once the tab is no longer of this account (logged out, or another one logged in). An expired session keeps it true. */
export const AliveContext = createContext<() => boolean>(() => true);

/** An open contact sheet, which has to follow what is recorded or undone outside its form. */
export type OpenSheet = {
  hold: () => Promise<() => void>; // saves what is pending; the function returned runs once "talked today" is stored
  refresh: () => Promise<unknown>;
  check: () => void; // the answer got lost: brings what the server has, if it changed
};
const sheets = new Map<string, OpenSheet>();
/** Returns the function that stops watching. */
export function watchSheet(kind: Kind, id: number, sheet: OpenSheet) {
  const key = `${kind}-${id}`;
  sheets.set(key, sheet);
  return () => { if (sheets.get(key) === sheet) sheets.delete(key); };
}

/** Actions used by more than one screen. The schedule and the lists reload after each one. */
export function useActions() {
  const queryClient = useQueryClient();
  const showToast = useToast(); // already silent once the account left (see OwnToasts)
  const alive = useContext(AliveContext);
  const openNote = useContext(NoteContext);
  const reload = () => queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  // Only for a sheet on screen: a cache entry created here would outlive its gcTime 0 and open the next sheet with old data.
  const keep = (kind: Kind, contact: Contact) => {
    if (alive()) queryClient.setQueryData<Contact>(['contact', kind, contact.id], (old) => old && contact);
  };

  /** Returns false if the action failed (the user has already been told). */
  async function run(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      showToast(messageOf(e));
      void reload(); // not awaited: offline, this only finishes when the connection comes back
      return false;
    }
    await reload();
    return true;
  }

  /** Stores that the broker talked today, with or without a note. Throws if it fails. */
  async function record(kind: Kind, id: number, data: { text?: string | null; returnDate?: string | null }) {
    const sheet = sheets.get(`${kind}-${id}`);
    const stored = await sheet?.hold();
    // The save above may have taken long. Both callers catch this, and their message is not shown anymore.
    if (!alive()) throw new Error('Não foi possível salvar.');
    try {
      const result = await api.logConversation(kind, id, data);
      keep(kind, result.contact);
      stored?.();
      return result;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) sheet?.check();
      void reload(); // it may have been stored (the return date too); not awaited: offline, it only ends with the connection
      throw e;
    }
  }

  async function undo(kind: Kind, id: number, conversationId: number | null, previous: Previous) {
    try {
      const send = (note: number | null) => api.undoConversation(kind, id, { conversationId: note, ...previous });
      if (!alive()) return;
      keep(kind, await send(conversationId).catch((e) => {
        // The note is already gone (erased in the sheet, or an undo whose answer got lost): the dates still go back.
        if (conversationId !== null && e instanceof ApiError && e.status === 404 && alive()) return send(null);
        throw e;
      }));
    } catch (e) {
      // Offered again: what was there before exists only here.
      showToast(messageOf(e), () => void undo(kind, id, conversationId, previous));
      void reload();
      return;
    }
    await sheets.get(`${kind}-${id}`)?.refresh();
    await reload();
  }

  /** The message with "Anotar" and "Desfazer" shown after "Falei hoje". */
  function offerNote(request: NoteRequest & { previous: Previous; offer: string }, text = request.offer) {
    showToast(text, () => void undo(request.kind, request.id, null, request.previous), () => openNote(request));
  }

  /** "Falei hoje", in one tap. */
  async function talkedToday(kind: Kind, id: number, name: string) {
    let result;
    try {
      result = await record(kind, id, {});
    } catch (e) {
      showToast(messageOf(e));
      return false;
    }
    const offer = `${shorten(name)}: próximo contato em ${formatDate(result.contact.nextContact)}`;
    offerNote({ kind, id, name, returnDate: null, previous: result.previous, offer });
    await sheets.get(`${kind}-${id}`)?.refresh();
    await reload();
    return true;
  }

  /** What "Salvar" does in the dialog. Throws if it fails, so the dialog keeps what was typed. */
  async function saveNote(request: NoteRequest, text: string, returnDate: string | null) {
    const { kind, id, name } = request;
    const result = await record(kind, id, { text: text || null, returnDate });
    const { returnDate: next, nextContact } = result.contact;
    showToast(`${shorten(name)}: ${next ? `retorno em ${formatDate(next)}` : `próximo contato em ${formatDate(nextContact)}`}`,
      () => void undo(kind, id, result.conversation?.id ?? null, request.previous ?? result.previous));
    void (async () => { // the dialog closes without waiting for this
      await sheets.get(`${kind}-${id}`)?.refresh();
      await reload();
    })();
  }

  const congratulate = (kind: Kind, id: number, name: string) => run(async () => {
    await api.congratulate(kind, id);
    showToast(`${shorten(name)}: parabéns registrado.`, () => run(() => api.undoCongratulations(kind, id)));
  });
  return { run, reload, talkedToday, saveNote, offerNote, openNote, congratulate, shorten };
}
