import dayjs from 'dayjs';
import type { Broker, Contact, Kind } from '../api';

// Stands in for the backend behind "fetch", so api.ts runs for real. Everything here is made up.

export const PASSWORD = 'senha-inventada';
export const ANA: Broker = { id: 1, name: 'Corretora Um', email: 'um@example.test' };
export const BENTO: Broker = { id: 2, name: 'Corretor Dois', email: 'dois@example.test' };

const day = (offset = 0) => dayjs().add(offset, 'day').format('YYYY-MM-DD');
const contact = (id: number, fields: Record<string, string>): Contact => ({
  id, status: 'CLIENT', planDate: day(-90), lastContact: day(-90), nextContact: day(), returnDate: null, ...fields,
});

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

  function answer({ method, path, session, broker: header, body }: Seen): Answer {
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
      const tasks = own.people.map((c) => ({
        date: day(), type: 'FOLLOW_UP', source: 'PERSON', contactId: c.id, title: c.name, company: null, contactPerson: null,
        status: c.status, planDate: c.planDate, lastContact: c.lastContact, overdueSince: null, insurer: null, plan: null, age: null,
        phones: [], returnDate: null, lastConversation: null,
      }));
      return { status: 200, body: { today: day(), noContacts: false, tasks } };
    }
    const match = /^\/api\/(people|companies)(?:\/(\d+)(\/.*)?)?$/.exec(path);
    if (!match) return { status: 404 };
    const list = own[match[1] as Kind];
    if (!match[2] && method === 'POST') {
      const created = contact(++lastId, body);
      list.push(created);
      return { status: 200, body: created };
    }
    if (!match[2]) return { status: 200, body: { items: list, total: list.length } };
    const found = list.find((c) => c.id === Number(match[2]));
    if (!found) return { status: 404 }; // also for the contact of another account
    const sub = match[3] ?? '';
    if (!sub && method === 'GET') return { status: 200, body: found };
    if (!sub && method === 'PUT') {
      const { base: _, ...fields } = body;
      return { status: 200, body: Object.assign(found, fields) };
    }
    if (!sub && method === 'DELETE') {
      list.splice(list.indexOf(found), 1);
      return { status: 204 };
    }
    if (sub === '/conversations' && method === 'GET') return { status: 200, body: { items: [], total: 0 } };
    if (sub === '/conversations') {
      const previous = { lastContact: found.lastContact, returnDate: found.returnDate };
      Object.assign(found, { lastContact: day(), nextContact: day(60) });
      const conversation = body.text ? { id: ++conversationId, talkedOn: day(), text: body.text } : null;
      return { status: 200, body: { contact: found, conversation, previous } };
    }
    if (sub === '/conversations/undo') return { status: 200, body: Object.assign(found, { lastContact: body.lastContact }) };
    return { status: 404 };
  }

  async function fetch(url: string, init: RequestInit = {}) {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    const seen: Seen = { method: init.method ?? 'GET', path: url.split('?')[0], session, broker: new Headers(init.headers).get('X-Broker'), body };
    requests.push(seen);
    const index = holds.findIndex((h) => h.match === `${seen.method} ${seen.path}`);
    let release: Release = {};
    if (index >= 0) {
      const [hold] = holds.splice(index, 1);
      hold.arrived();
      release = await hold.released;
    }
    const lost = release.status === 'lost';
    const result = typeof release.status === 'number' ? { status: release.status, body: release.body } : answer(seen);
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
