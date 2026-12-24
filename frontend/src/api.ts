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
};
export type Schedule = { today: string; noContacts: boolean; tasks: Task[] };

/** A contact under review in the import. Dates are dd/mm/yyyy. */
export type ImportRow = {
  type: 'PERSON' | 'COMPANY'; status: Status;
  name: string; phone: string; phone2: string; cnpj: string; decisionMakerPhone: string; hrPhone: string; contactPhone: string;
  contactPerson: string; birthDate: string; planDate: string; lastContact: string; insurer: string; plan: string;
};
export type RowReview = { errors: Record<string, string>; duplicate: string | null };

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

let onSessionExpired = () => {};
/** Sets what to do when the server asks to log in again (see main.tsx). */
export const setSessionExpiredHandler = (action: () => void) => { onSessionExpired = action; };

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const csrf = /(?:^|; )XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1];
  let response: Response;
  try {
    response = await fetch(url, {
      method: method,
      headers: {
        ...(body !== undefined && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
        ...(csrf && { 'X-XSRF-TOKEN': decodeURIComponent(csrf) }),
      },
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Tente de novo.');
  }
  const text = await response.text();
  if (response.ok) return (text ? JSON.parse(text) : undefined) as T;
  if (response.status === 401 && url !== '/api/auth/me') {
    onSessionExpired();
    throw new ApiError(401, 'Foi preciso entrar de novo. Agora é só repetir o que você estava fazendo.');
  }
  let error: { message?: string; fields?: Record<string, string> } = {};
  try { error = JSON.parse(text); } catch { /* response without JSON */ }
  throw new ApiError(response.status, error.message ?? (response.status === 404 ? 'Cadastro não encontrado.' : 'Algo deu errado. Tente de novo.'), error.fields);
}

function toFormData(content: Blob) {
  const data = new FormData();
  data.append('file', content);
  return data;
}

export const api = {
  // null = nobody logged in
  me: () => request<Broker>('GET', '/api/auth/me').catch((e: ApiError) => { if (e.status === 401) return null; throw e; }),
  login: (d: { email: string; password: string }) => request<Broker>('POST', '/api/auth/login', d),
  register: (d: { name: string; email: string; password: string }) => request<Broker>('POST', '/api/auth/register', d),
  logout: () => request<void>('POST', '/api/auth/logout'),

  schedule: (from: string, to: string) => request<Schedule>('GET', `/api/schedule?from=${from}&to=${to}`),
  reminders: () => request<ReminderIntervals>('GET', '/api/reminders'),
  saveReminders: (p: ReminderIntervals) => request<ReminderIntervals>('PUT', '/api/reminders', p),
  createSamples: () => request<void>('POST', '/api/samples'),

  list: (kind: Kind, search: string, filter: ContactFilter, page: number) =>
    request<{ items: Contact[]; total: number }>('GET', `/api/${kind}?${new URLSearchParams({ search, filter, page: String(page) })}`),
  get: (kind: Kind, id: number) => request<Contact>('GET', `/api/${kind}/${id}`),
  save: (kind: Kind, id: number | null, data: Record<string, unknown>) =>
    id ? request<Contact>('PUT', `/api/${kind}/${id}`, data) : request<Contact>('POST', `/api/${kind}`, data),
  remove: (kind: Kind, id: number) => request<void>('DELETE', `/api/${kind}/${id}`),
  logContact: (kind: Kind, id: number, date: string) => request<Contact>('PUT', `/api/${kind}/${id}/last-contact`, { date }),
  congratulate: (kind: Kind, id: number) => request<void>('PUT', `/api/${kind}/${id}/congratulations`),
  undoCongratulations: (kind: Kind, id: number) => request<void>('DELETE', `/api/${kind}/${id}/congratulations`),

  importOptions: () => request<{ photoEnabled: boolean }>('GET', '/api/imports'),
  readSpreadsheet: (a: File) => request<{ rows: ImportRow[]; ignoredColumns: string[] }>('POST', '/api/imports/spreadsheet', toFormData(a)),
  readPhoto: (photo: Blob) => request<{ row: ImportRow; uncertainty: string }[]>('POST', '/api/imports/photo', toFormData(photo)),
  reviewRows: (rows: ImportRow[]) => request<{ reviews: RowReview[] }>('POST', '/api/imports/review', { rows }),
  importRows: (rows: ImportRow[]) => request<{ saved: number; reviews: RowReview[] }>('POST', '/api/imports', { rows }),
};
