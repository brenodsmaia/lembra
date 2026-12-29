// Everything that talks to the backend goes through here.
export type Status = 'CLIENT' | 'LEAD';
export type Kind = 'people' | 'companies';
/** "expired" is set here in the frontend when the server asks to log in again. */
export type Broker = { id: number; name: string; email: string; expired?: boolean };
export type ReminderIntervals = { personMonths: number; companyMonths: number };

/** Person or company. The fields specific to each are in contacts.ts. */
export type Contact = {
  id: number;
  status: Status;
  planDate: string | null;
  lastContact: string;
  nextContact: string;
  returnDate: string | null; // day agreed to talk again; it wins over the reminder interval
  [field: string]: string | number | null;
};
export type ContactFilter = 'ALL' | 'OVERDUE' | 'CLIENTS' | 'LEADS';
export type Phone = { label: string; number: string };
export type Task = {
  date: string;
  type: 'BIRTHDAY' | 'FOLLOW_UP';
  source: 'PERSON' | 'COMPANY';
  contactId: number;
  title: string;
  company: string | null;
  contactPerson: string | null;
  status: Status;
  planDate: string | null;
  lastContact: string;
  overdueSince: string | null;
  insurer: string | null;
  plan: string | null;
  age: number | null;
  phones: Phone[];
  returnDate: string | null;
  lastConversation: { talkedOn: string; text: string } | null; // only when asking for a single day
};
export type Schedule = { today: string; noContacts: boolean; tasks: Task[] };

export type Conversation = { id: number; talkedOn: string; text: string };
/** What "Desfazer" gives back. */
export type Previous = { lastContact: string; returnDate: string | null };
export type Logged = { contact: Contact; conversation: Conversation | null; previous: Previous };

export type ReturnChange = { returnDate: string | null; shown: string | null };
export type NoteCorrection = { text: string; shown: string };

/** A contact under review in the import. Dates are dd/mm/yyyy. */
export type ImportRow = {
  type: 'PERSON' | 'COMPANY'; status: Status;
  name: string; phone: string; phone2: string; cnpj: string; decisionMakerPhone: string; hrPhone: string; contactPhone: string;
  contactPerson: string; birthDate: string; planDate: string; lastContact: string; insurer: string; plan: string;
};
export type RowReview = { errors: Record<string, string>; duplicate: string | null };

/** The stored record that lost the change to another screen: a contact or a note, depending on the request. */
type Current = Contact | Conversation;
export const isContact = (current?: Current): current is Contact => !!current && 'nextContact' in current;
export const isConversation = (current?: Current): current is Conversation => !!current && 'talkedOn' in current;

export class ApiError extends Error {
  /** "current" is the stored record, sent with the 409. */
  constructor(public status: number, message: string, public fields: Record<string, string> = {}, public current?: Current) {
    super(message);
  }
}

let onSessionExpired = () => {};
/** Sets what to do when the server asks to log in again (see AppRoot.tsx). */
export const setSessionExpiredHandler = (action: () => void) => { onSessionExpired = action; };

let shownAccount = (): number | undefined => undefined;
/** Sets how to know which account this tab is showing, if it knows already (see AppRoot.tsx). */
export const setShownAccountReader = (read: () => number | undefined) => { shownAccount = read; };

let logins = 0; // tells the requests of a previous login from those of the current one, even of the same account
const newLogin = (broker: Broker) => { logins++; return broker; };

const MAX_UPLOAD = 10 * 1024 * 1024; // same limit as the server
const FILE_TOO_LARGE = 'O arquivo passa de 10 MB. Envie um menor.';

/** For errors without our JSON, such as the ones that come from the proxy in front of the server. */
function defaultMessage(status: number, uploading: boolean) {
  if (status === 404) return 'Cadastro não encontrado.';
  if (status === 413) return uploading ? FILE_TOO_LARGE : 'São dados demais para enviar de uma vez. Envie menos por vez.';
  if (status === 429) return 'Foram muitas tentativas. Espere alguns minutos e tente de novo.';
  if (status >= 502 && status <= 504) return 'O Lembra está fora do ar no momento. Espere um pouco e tente de novo.';
  return 'Algo deu errado. Tente de novo.';
}

function parseJson(text: string) {
  try { return JSON.parse(text); } catch { return undefined; }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const csrf = /(?:^|; )XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1];
  const uploading = body instanceof FormData;
  // Every tab shares the session: the server refuses the request if it is no longer of the account shown here.
  const account = shownAccount();
  const login = logins;
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method: method,
      headers: {
        ...(body !== undefined && !uploading && { 'Content-Type': 'application/json' }),
        ...(csrf && { 'X-XSRF-TOKEN': decodeURIComponent(csrf) }),
        ...(account !== undefined && { 'X-Broker': String(account) }),
      },
      body: body === undefined || uploading ? body : JSON.stringify(body),
    });
    text = await response.text();
  } catch {
    throw new ApiError(0, uploading
      ? 'A conexão caiu durante o envio. Confira se o arquivo tem menos de 10 MB e tente de novo.'
      : 'Sem conexão com o servidor. Tente de novo.');
  }
  const json = parseJson(text);
  if (response.ok) {
    if (text && json === undefined) throw new ApiError(0, defaultMessage(0, uploading)); // a page from the proxy instead of data
    return json as T;
  }
  if (response.status === 401 && url !== '/api/auth/me') {
    // A late answer, to a request made before the current login, says nothing about the session of now.
    if (account === shownAccount() && login === logins) onSessionExpired();
    throw new ApiError(401, 'Foi preciso entrar de novo. Agora é só repetir o que você estava fazendo.');
  }
  throw new ApiError(response.status, json?.message || defaultMessage(response.status, uploading), json?.fields ?? {}, json?.current);
}

async function upload<T>(url: string, content: Blob) {
  if (content.size > MAX_UPLOAD) throw new ApiError(413, FILE_TOO_LARGE);
  const data = new FormData();
  data.append('file', content);
  return request<T>('POST', url, data);
}

export const api = {
  // null = nobody logged in
  me: () => request<Broker>('GET', '/api/auth/me').catch((e: ApiError) => { if (e.status === 401) return null; throw e; }),
  login: (d: { email: string; password: string }) => request<Broker>('POST', '/api/auth/login', d).then(newLogin),
  authOptions: () => request<{ inviteRequired: boolean; emailEnabled: boolean }>('GET', '/api/auth/options'),
  register: (d: { name: string; email: string; password: string; inviteCode?: string }) => request<Broker>('POST', '/api/auth/register', d).then(newLogin),
  logout: () => request<void>('POST', '/api/auth/logout'),
  // The secret of an email link only travels in the body: addresses end up in logs.
  forgotPassword: (email: string) => request<void>('POST', '/api/auth/password/forgot', { email }),
  resetPassword: (token: string, password: string) => request<void>('POST', '/api/auth/password/reset', { token, password }),
  confirmEmail: (token: string) => request<void>('POST', '/api/auth/email/confirm', { token }),
  resendConfirmation: (brokerId: number) => request<void>('POST', '/api/auth/email/confirmation', { brokerId }),
  account: () => request<{ emailConfirmed: boolean; emailEnabled: boolean }>('GET', '/api/auth/account'),
  deleteAccount: (brokerId: number, password: string) => request<void>('POST', '/api/auth/account/deletion', { brokerId, password }),

  schedule: (from: string, to: string) => request<Schedule>('GET', `/api/schedule?from=${from}&to=${to}`),
  reminders: () => request<ReminderIntervals>('GET', '/api/reminders'),
  saveReminders: (p: ReminderIntervals) => request<ReminderIntervals>('PUT', '/api/reminders', p),
  createSamples: () => request<void>('POST', '/api/samples'),

  list: (kind: Kind, search: string, filter: ContactFilter, page: number) =>
    request<{ items: Contact[]; total: number }>('GET', `/api/${kind}?${new URLSearchParams({ search, filter, page: String(page) })}`),
  get: (kind: Kind, id: number) => request<Contact>('GET', `/api/${kind}/${id}`),
  // "base" is what the form had before the changes: with it the server saves only what changed.
  save: (kind: Kind, id: number | null, data: Record<string, unknown>, base?: Record<string, unknown>) =>
    id ? request<Contact>('PUT', `/api/${kind}/${id}`, { ...data, base }) : request<Contact>('POST', `/api/${kind}`, data),
  remove: (kind: Kind, id: number) => request<void>('DELETE', `/api/${kind}/${id}`),
  // Records that the broker talked today. Without "returnDate" the return date is cleared.
  logConversation: (kind: Kind, id: number, data: { text?: string | null; returnDate?: string | null }) =>
    request<Logged>('POST', `/api/${kind}/${id}/conversations`, data),
  undoConversation: (kind: Kind, id: number, data: Previous & { conversationId: number | null }) =>
    request<Contact>('POST', `/api/${kind}/${id}/conversations/undo`, data),
  conversations: (kind: Kind, id: number, page: number) =>
    request<{ items: Conversation[]; total: number }>('GET', `/api/${kind}/${id}/conversations?page=${page}`),
  removeConversation: (kind: Kind, id: number, conversationId: number) => request<void>('DELETE', `/api/${kind}/${id}/conversations/${conversationId}`),
  // Changes only the text of a note. "shown" is the text the screen had: if it is no longer that, 409.
  correctConversation: (kind: Kind, id: number, conversationId: number, data: NoteCorrection) =>
    request<Conversation>('PUT', `/api/${kind}/${id}/conversations/${conversationId}`, data),
  // Moves (or cancels, with null) the return without a talk. "shown" is what the screen had: if it is no longer that, 409.
  changeReturn: (kind: Kind, id: number, data: ReturnChange) => request<Contact>('PUT', `/api/${kind}/${id}/return`, data),
  undoReturn: (kind: Kind, id: number, data: ReturnChange) => request<Contact>('POST', `/api/${kind}/${id}/return/undo`, data),
  congratulate: (kind: Kind, id: number) => request<void>('PUT', `/api/${kind}/${id}/congratulations`),
  undoCongratulations: (kind: Kind, id: number) => request<void>('DELETE', `/api/${kind}/${id}/congratulations`),

  importOptions: () => request<{ photoEnabled: boolean }>('GET', '/api/imports'),
  readSpreadsheet: (a: File) => upload<{ rows: ImportRow[]; ignoredColumns: string[] }>('/api/imports/spreadsheet', a),
  readPhoto: (photo: Blob) => upload<{ row: ImportRow; uncertainty: string }[]>('/api/imports/photo', photo),
  reviewRows: (rows: ImportRow[]) => request<{ reviews: RowReview[] }>('POST', '/api/imports/review', { rows }),
  importRows: (rows: ImportRow[]) => request<{ saved: number; reviews: RowReview[] }>('POST', '/api/imports', { rows }),
};
