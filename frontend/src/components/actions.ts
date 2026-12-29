import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { createContext, useContext } from 'react';
import { api, ApiError, isContact, type Contact, type Kind, type NoteCorrection, type Previous, type ReturnChange } from '../api';
import { formatDate, overdueText } from '../formats';
import { useToast } from './Toasts';

/** A full name can have 120 letters; the message stays short and still says who it is about. */
const shorten = (name: string) => (name.length > 28 ? `${name.slice(0, 27).trimEnd()}…` : name);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');

/** No answer, or a failure of the server or of the way to it: it may have stored what was sent. */
export const maybeStored = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || e.status >= 500;

/** What the "Quando falar de novo?" dialog is opened with. "returnDate" is the return the screen was showing. */
export type ReturnRequest = { kind: Kind; id: number; name: string; returnDate: string | null };
/** Opens that dialog, which also lives in the app shell. Call it from a tap. */
export const ReturnContext = createContext<(request: ReturnRequest) => void>(() => {});

/** Which note is being corrected. */
export type NoteTarget = { kind: Kind; id: number; conversationId: number };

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
  const openReturn = useContext(ReturnContext);
  const reload = async () => {
    // A first read of the notes still on its way would be taken as the new one, without what was just changed.
    await queryClient.cancelQueries({ queryKey: ['conversations'] });
    await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  };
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
      if (maybeStored(e)) sheet?.check();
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

  // Moving the return does not touch the form of an open sheet: it is neither saved ("hold") nor saved again ("refresh").

  /**
   * Moves the return to another day, or cancels it (null), without a talk. "shown" is the return on the screen,
   * which "Desfazer" gives back. Throws if it fails, so the dialog can say why.
   */
  async function changeReturn({ kind, id, name }: ReturnRequest, returnDate: string | null, shown: string | null) {
    if (!alive()) throw new Error('Não foi possível salvar.'); // not shown: the screens of this account are gone
    let contact;
    try {
      contact = await api.changeReturn(kind, id, { returnDate, shown });
    } catch (e) {
      if (e instanceof ApiError && isContact(e.current)) keep(kind, e.current);
      void reload(); // it may have been stored, or changed elsewhere; not awaited: offline, it only ends with the connection
      throw e;
    }
    keep(kind, contact);
    const next = contact.returnDate ? `retorno em ${formatDate(contact.returnDate)}`
      : `retorno cancelado. ${overdueText(contact.nextContact, dayjs().format('YYYY-MM-DD'), null) || `Próximo contato em ${formatDate(contact.nextContact)}`}`;
    showToast(`${shorten(name)}: ${next}`, () => void undoReturn(kind, id, name, { returnDate: shown, shown: returnDate }));
    void reload();
  }

  async function undoReturn(kind: Kind, id: number, name: string, change: ReturnChange) {
    if (!alive()) return;
    try {
      keep(kind, await api.undoReturn(kind, id, change));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        if (isContact(e.current)) keep(kind, e.current);
        showToast(`O retorno de ${shorten(name)} mudou em outra tela e foi mantido.`);
      } else showToast(messageOf(e), () => void undoReturn(kind, id, name, change)); // the previous return exists only here
      void reload();
      return;
    }
    await reload();
  }

  // Correcting a note does not change the contact: nothing to keep, and the form of an open sheet is left alone.

  /** Changes the text of a note. "shown" is what the screen had, which "Desfazer" gives back. Throws if it fails. */
  async function correctNote(target: NoteTarget, { text, shown }: NoteCorrection) {
    if (!alive()) throw new Error('Não foi possível salvar.'); // not shown: the screens of this account are gone
    let note;
    try {
      note = await api.correctConversation(target.kind, target.id, target.conversationId, { text, shown });
    } catch (e) {
      void reload(); // it may have been stored, changed or erased elsewhere; not awaited, as in changeReturn
      throw e;
    }
    showToast('Anotação corrigida.', () => void undoCorrection(target, { text: shown, shown: note.text }));
    void reload();
  }

  async function undoCorrection(target: NoteTarget, change: NoteCorrection) {
    if (!alive()) return;
    try {
      await api.correctConversation(target.kind, target.id, target.conversationId, change);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 409) showToast('A anotação mudou de novo e foi mantida como está.');
      else if (status === 404) showToast('Esta anotação já foi apagada.');
      else showToast(messageOf(e), () => void undoCorrection(target, change)); // the previous text exists only here
      void reload();
      return;
    }
    await reload();
  }

  const congratulate = (kind: Kind, id: number, name: string) => run(async () => {
    await api.congratulate(kind, id);
    showToast(`${shorten(name)}: parabéns registrado.`, () => run(() => api.undoCongratulations(kind, id)));
  });
  return { run, reload, talkedToday, saveNote, offerNote, openNote, openReturn, changeReturn, correctNote, congratulate, shorten };
}
