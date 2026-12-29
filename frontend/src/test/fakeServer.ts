import dayjs from 'dayjs';
import type { Broker, Contact, Conversation, Kind } from '../api';

// Stands in for the backend behind "fetch", so api.ts runs for real. Everything here is made up.

export const PASSWORD = 'senha-inventada';
export const ANA: Broker = { id: 1, name: 'Corretora Um', email: 'um@example.test' };
export const BENTO: Broker = { id: 2, name: 'Corretor Dois', email: 'dois@example.test' };

export const day = (offset = 0) => dayjs().add(offset, 'day').format('YYYY-MM-DD');
/** Both kinds of contact are reminded at the same interval here. */
export const MONTHS = 2;
/** The return date, or else the last contact plus the interval. */
const followUp = (c: Contact) => Object.assign(c, { nextContact: c.returnDate ?? dayjs(c.lastContact).add(MONTHS, 'month').format('YYYY-MM-DD') });
// The last contact is old enough to be overdue by the interval alone.
const contact = (id: number, fields: Record<string, string>): Contact => followUp({
  id, status: 'CLIENT', planDate: day(-90), lastContact: day(-90), nextContact: '', returnDate: null, ...fields,
});

/** The same order as the server: the date rules, a repeated request, a change made elsewhere, then the new return. */
function changeReturn(found: Contact, { returnDate = null, shown = null }: { returnDate?: string | null; shown?: string | null }, undo: boolean): Answer {
  const reason = returnDate === null ? null
    : returnDate > dayjs().add(2, 'year').format('YYYY-MM-DD') ? 'Escolha um dia até dois anos à frente.'
    : undo ? (returnDate < '1950-01-01' ? 'Confira o ano informado.' : null)
    : returnDate < day() ? 'Escolha um dia de hoje em diante.' : null;
  if (reason) return { status: 400, body: { message: reason, fields: { returnDate: reason } } };
  if (found.returnDate !== returnDate) {
    if (found.returnDate !== shown) return { status: 409, body: { message: 'Este cadastro foi alterado em outra tela.', fields: {}, current: found } };
    followUp(Object.assign(found, { returnDate }));
  }
  return { status: 200, body: found };
}

const refusedText = (message: string, text: string): Answer => ({ status: 400, body: { message, fields: { text } } });

/** The rest of the server's order: the note, an empty text, a repeated request, a change made elsewhere, then the new text. */
function correctNote(note: Conversation | undefined, { text, shown }: { text?: string | null; shown?: string | null }): Answer {
  if (!note) return { status: 404 };
  const typed = (text ?? '').trim();
  const empty = 'Escreva o que ficou combinado. Para tirar a anotação, use Apagar.';
  if (!typed) return refusedText(empty, empty);
  if (note.text !== typed) {
    if (note.text !== shown) return { status: 409, body: { message: 'Este cadastro foi alterado em outra tela.', fields: {}, current: note } };
    note.text = typed;
  }
  return { status: 200, body: note };
}

/**
 * "session" is the account the request arrived with; null if there was none.
 * "broker" is the X-Broker header, the account the tab says it is showing. "status" is how it was answered.
 */
export type Seen = { method: string; path: string; session: number | null; broker: string | null; body: any; status?: number };
type Answer = { status: number; body?: unknown };
/** "lost": the server does what was asked, and the answer never arrives. */
type Release = { status?: number | 'lost'; body?: unknown };
type Hold = { match: string; arrived: () => void; released: Promise<Release> };

/** Addresses where the server does not look at X-Broker. */
const UNCHECKED = ['me', 'login', 'logout', 'register', 'options', 'password/forgot', 'password/reset'].map((p) => `/api/auth/${p}`);

export function fakeServer() {
  const accounts = [ANA, BENTO];
  const data: Record<number, { people: Contact[]; companies: Contact[] }> = {
    [ANA.id]: {
      people: [contact(11, { name: 'Cliente Alfa', phone: '11900000001' })],
      companies: [contact(31, { tradeName: 'Padaria Inventada', cnpj: '11111111000111' })],
    },
    [BENTO.id]: { people: [contact(21, { name: 'Cliente Beta', phone: '11900000002' })], companies: [] },
  };
  const requests: Seen[] = [];
  const holds: Hold[] = [];
  let session: number | null = ANA.id;
  let conversationId = 100;
  let lastId = 500;
  const notes: Record<number, Conversation[]> = {}; // by contact id, which is never repeated here
  const notesOf = (contactId: number) => (notes[contactId] ??= []);
  const addNote = (contactId: number, talkedOn: string, text: string) => {
    const note = { id: ++conversationId, talkedOn, text };
    notesOf(contactId).push(note);
    return note;
  };
  /** False if the contact has no such note. */
  const removeNote = (contactId: number, noteId: number) => {
    const index = notesOf(contactId).findIndex((n) => n.id === noteId);
    if (index >= 0) notesOf(contactId).splice(index, 1);
    return index >= 0;
  };

  function answer({ method, path, session, broker: header, body }: Seen, query: URLSearchParams): Answer {
    const broker = accounts.find((a) => a.id === session);
    if (path === '/api/auth/login') {
      const found = accounts.find((a) => a.email === body.email);
      const wrong = 'E-mail ou senha incorretos.';
      return found && body.password === PASSWORD ? { status: 200, body: found } : { status: 400, body: { message: wrong, fields: { password: wrong } } };
    }
    if (path === '/api/auth/options') return { status: 200, body: { inviteRequired: false, emailEnabled: false } };
    if (!broker) return { status: 401, body: { message: 'Entre para continuar.' } };
    if (header !== null && header !== String(broker.id) && !UNCHECKED.includes(path)) return { status: 401 };
    if (path === '/api/auth/me') return { status: 200, body: broker };
    // These two also ask for the account in the body.
    if ((path === '/api/auth/account/deletion' || path === '/api/auth/email/confirmation') && body.brokerId !== broker.id) return { status: 401 };
    if (path === '/api/auth/logout' || path === '/api/auth/account/deletion') return { status: 204 };
    if (path === '/api/auth/account') return { status: 200, body: { emailConfirmed: true, emailEnabled: false } };
    if (path === '/api/imports' && method === 'GET') return { status: 200, body: { photoEnabled: true } };
    if (path === '/api/imports/photo') return { status: 200, body: [] };
    if (path === '/api/imports/spreadsheet') return { status: 200, body: { rows: [], ignoredColumns: [] } };
    const own = data[broker.id];
    if (path === '/api/imports/review') return { status: 200, body: { reviews: body.rows.map(() => ({ errors: {}, duplicate: null })) } };
    if (path === '/api/imports') {
      own.people.push(...body.rows.map((r: Record<string, string>) => contact(++lastId, { name: r.name })));
      return { status: 200, body: { saved: body.rows.length, reviews: [] } };
    }
    if (path === '/api/schedule') {
      const from = query.get('from')!, to = query.get('to')!;
      // Only people, and no repetitions: each shows on its next day, or today if that has passed.
      const followUps = own.people.map((c) => ({ c, date: c.nextContact < day() ? day() : c.nextContact, type: 'FOLLOW_UP' }));
      const birthdays = own.people.filter((c) => String(c.birthDate ?? '').startsWith(dayjs().format('DD/MM'))).map((c) => ({ c, date: day(), type: 'BIRTHDAY' }));
      const tasks = [...birthdays, ...followUps].filter((t) => t.date >= from && t.date <= to).map(({ c, date, type }) => ({
        date, type, source: 'PERSON', contactId: c.id, title: c.name, company: null, contactPerson: null,
        status: c.status, planDate: c.planDate, lastContact: c.lastContact, insurer: null, plan: null, age: null, phones: [], lastConversation: null,
        overdueSince: type === 'FOLLOW_UP' && c.nextContact < day() ? c.nextContact : null,
        returnDate: type === 'FOLLOW_UP' ? c.returnDate : null,
      }));
      return { status: 200, body: { today: day(), noContacts: !own.people.length && !own.companies.length, tasks } };
    }
    const match = /^\/api\/(people|companies)(?:\/(\d+)(\/.*)?)?$/.exec(path);
    if (!match) return { status: 404 };
    const list = own[match[1] as Kind];
    if (!match[2] && method === 'POST') {
      const created = contact(++lastId, body);
      list.push(created);
      return { status: 201, body: created };
    }
    if (!match[2]) return { status: 200, body: { items: list, total: list.length } };
    const found = list.find((c) => c.id === Number(match[2]));
    const sub = match[3] ?? '';
    const note = /^\/conversations\/(\d+)$/.exec(sub);
    // As the server does, the size of a corrected note is refused before looking for anything.
    if (note && method === 'PUT' && String(body.text ?? '').length > 500) return refusedText('Confira os campos destacados.', 'Use até 500 caracteres.');
    if (!found) return { status: 404 }; // also for the contact of another account
    if (!sub && method === 'GET') return { status: 200, body: found };
    if (!sub && method === 'PUT') {
      const { base: _, ...fields } = body;
      return { status: 200, body: followUp(Object.assign(found, fields)) };
    }
    if (!sub && method === 'DELETE') {
      list.splice(list.indexOf(found), 1);
      return { status: 204 };
    }
    if (sub === '/conversations' && method === 'GET') {
      // Newest first, and on the same day the last one created, all in one page.
      const items = [...notesOf(found.id)].sort((a, b) => b.talkedOn.localeCompare(a.talkedOn) || b.id - a.id);
      return { status: 200, body: { items, total: items.length } };
    }
    if (sub === '/conversations' && method === 'POST') {
      const previous = { lastContact: found.lastContact, returnDate: found.returnDate };
      followUp(Object.assign(found, { lastContact: day(), returnDate: body.returnDate ?? null }));
      const conversation = body.text ? addNote(found.id, day(), body.text) : null;
      return { status: 200, body: { contact: found, conversation, previous } };
    }
    if (sub === '/conversations/undo') {
      if (body.conversationId !== null && !removeNote(found.id, body.conversationId)) return { status: 404 };
      return { status: 200, body: followUp(Object.assign(found, { lastContact: body.lastContact, returnDate: body.returnDate })) };
    }
    if (note && method === 'PUT') return correctNote(notesOf(found.id).find((n) => n.id === Number(note[1])), body);
    if (note && method === 'DELETE') return { status: removeNote(found.id, Number(note[1])) ? 204 : 404 };
    if (sub === '/return' && method === 'PUT') return changeReturn(found, body, false);
    if (sub === '/return/undo' && method === 'POST') return changeReturn(found, body, true);
    return { status: 404 };
  }

  async function fetch(url: string, init: RequestInit = {}) {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    const [path, query] = url.split('?');
    const seen: Seen = { method: init.method ?? 'GET', path, session, broker: new Headers(init.headers).get('X-Broker'), body };
    requests.push(seen);
    const index = holds.findIndex((h) => h.match === `${seen.method} ${seen.path}`);
    let release: Release = {};
    if (index >= 0) {
      const [hold] = holds.splice(index, 1);
      hold.arrived();
      release = await hold.released;
    }
    const lost = release.status === 'lost';
    const result = typeof release.status === 'number' ? { status: release.status, body: release.body } : answer(seen, new URLSearchParams(query));
    seen.status = result.status;
    if (result.status < 300) {
      if (seen.path === '/api/auth/login') session = (result.body as Broker).id;
      // A late logout or deletion only ends the session of whoever asked.
      if ((seen.path === '/api/auth/logout' || seen.path === '/api/auth/account/deletion') && seen.session === session) session = null;
    }
    if (lost) throw new TypeError('Failed to fetch');
    return new Response(result.body === undefined ? null : JSON.stringify(result.body), { status: result.status });
  }

  return {
    fetch,
    requests,
    data,
    /** A note that is already there, or written in another tab or device. */
    addNote,
    removeNote,
    notesOf,
    /** A note corrected in another tab or device. */
    changeNote: (contactId: number, noteId: number, text: string) => { notesOf(contactId).find((n) => n.id === noteId)!.text = text; },
    /** A change made in another tab or device. */
    moveReturn: (id: number, returnDate: string | null) => {
      const found = Object.values(data).flatMap((d) => [...d.people, ...d.companies]).find((c) => c.id === id)!;
      followUp(Object.assign(found, { returnDate }));
    },
    expire: () => { session = null; },
    /** The browser's session changes without this tab doing anything. */
    loginElsewhere: (broker: Broker) => { session = broker.id; },
    /** Holds the next "METHOD /path" request. "release" answers it, with another status and body if given. */
    hold(match: string) {
      let arrived = () => {};
      let release: (status?: Release['status'], body?: unknown) => void = () => {};
      const hasArrived = new Promise<void>((ok) => { arrived = ok; });
      holds.push({ match, arrived, released: new Promise((ok) => { release = (status, body) => ok({ status, body }); }) });
      return { arrived: hasArrived, release };
    },
    /** The requests that change something, as "METHOD /path" and the account they arrived with. */
    sent: (start: string) => requests.filter((r) => `${r.method} ${r.path}`.startsWith(start)),
  };
}
