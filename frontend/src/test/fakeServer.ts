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

/** "session" is the account the request arrived with; null if there was none. */
export type Seen = { method: string; path: string; session: number | null; body: any };
type Answer = { status: number; body?: unknown };
type Hold = { match: string; arrived: () => void; released: Promise<number | undefined> };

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

  function answer({ method, path, session, body }: Seen): Answer {
    const broker = accounts.find((a) => a.id === session);
    if (path === '/api/auth/login') {
      const found = accounts.find((a) => a.email === body.email);
      return found && body.password === PASSWORD ? { status: 200, body: found } : { status: 401, body: { message: 'E-mail ou senha incorretos.' } };
    }
    if (path === '/api/auth/options') return { status: 200, body: { inviteRequired: false, emailEnabled: false } };
    if (!broker) return { status: 401, body: { message: 'Entre para continuar.' } };
    if (path === '/api/auth/me') return { status: 200, body: broker };
    if (path === '/api/auth/logout' || path === '/api/auth/account/deletion') return { status: 204 };
    if (path === '/api/auth/account') return { status: 200, body: { emailConfirmed: true, emailEnabled: false } };
    if (path === '/api/imports') return { status: 200, body: { photoEnabled: true } };
    if (path === '/api/imports/photo') return { status: 200, body: [] };
    const own = data[broker.id];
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
    const seen = { method: init.method ?? 'GET', path: url.split('?')[0], session, body };
    requests.push(seen);
    const index = holds.findIndex((h) => h.match === `${seen.method} ${seen.path}`);
    let status: number | undefined;
    if (index >= 0) {
      const [hold] = holds.splice(index, 1);
      hold.arrived();
      status = await hold.released;
    }
    const result = status ? { status, body: undefined } : answer(seen);
    if (result.status < 300) {
      if (seen.path === '/api/auth/login') session = (result.body as Broker).id;
      if (seen.path === '/api/auth/logout' || seen.path === '/api/auth/account/deletion') session = null;
    }
    return new Response(result.body === undefined ? null : JSON.stringify(result.body), { status: result.status });
  }

  return {
    fetch,
    requests,
    expire: () => { session = null; },
    /** Holds the next "METHOD /path" request. "release" answers it, with an error status if given. */
    hold(match: string) {
      let arrived = () => {};
      let release: (status?: number) => void = () => {};
      const hasArrived = new Promise<void>((ok) => { arrived = ok; });
      holds.push({ match, arrived, released: new Promise((ok) => { release = ok; }) });
      return { arrived: hasArrived, release };
    },
    /** The requests that change something, as "METHOD /path" and the account they arrived with. */
    sent: (start: string) => requests.filter((r) => `${r.method} ${r.path}`.startsWith(start)),
  };
}
