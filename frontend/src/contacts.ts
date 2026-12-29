import type { Contact, Phone, Status, Kind } from './api';
import { formatCnpj, formatPartialDate, formatPhone } from './formats';

type Field = { id: string; label: string; format?: (t: string) => string; required?: boolean; hint?: string; help?: string; phone?: boolean; digitsOnly?: boolean; multiline?: boolean; options?: string[] };

/** What a contact form holds, already formatted as it shows on screen. */
export type Values = Record<string, string | null>;

const YEAR_HINT = 'Se não souber o ano, deixe só dia e mês.';
/** Suggestions for the insurer field. Any other value can be typed. */
const INSURERS = ['Amil', 'Assim Saúde', 'Bradesco Saúde', 'Care Plus', 'Hapvida', 'NotreDame Intermédica', 'Omint', 'Porto Saúde', 'Prevent Senior', 'SulAmérica', 'Unimed'];
const PLAN_FIELDS: Field[] = [
  { id: 'insurer', label: 'Operadora', hint: 'Ex.: Bradesco Saúde', options: INSURERS },
  { id: 'plan', label: 'Plano', hint: 'Ex.: Top Nacional' },
];
const NOTES_FIELD: Field = { id: 'notes', label: 'Observação', help: 'Não escreva informações de saúde.', multiline: true };

/** To add a form field, add a line here (and the field in the backend). */
export const CONTACT_KINDS: Record<Kind, {
  title: string; singular: string; plural: string; newLabel: string; editLabel: string; emptyText: string; search: string; color: 'info' | 'warning'; fields: Field[];
}> = {
  people: {
    title: 'Pessoas', singular: 'pessoa', plural: 'pessoas', newLabel: 'Nova pessoa', editLabel: 'Editar pessoa', emptyText: 'Nenhuma pessoa cadastrada ainda.',
    search: 'Buscar por nome, telefone ou operadora', color: 'info',
    fields: [
      { id: 'name', label: 'Nome', required: true },
      { id: 'phone', label: 'Telefone', format: formatPhone, required: true, phone: true },
      { id: 'phone2', label: 'Telefone 2', format: formatPhone, phone: true },
      { id: 'birthDate', label: 'Data de nascimento', format: formatPartialDate, hint: 'dd/mm/aaaa', help: YEAR_HINT, digitsOnly: true },
      ...PLAN_FIELDS,
      NOTES_FIELD,
    ],
  },
  companies: {
    title: 'Empresas', singular: 'empresa', plural: 'empresas', newLabel: 'Nova empresa', editLabel: 'Editar empresa', emptyText: 'Nenhuma empresa cadastrada ainda.',
    search: 'Buscar por nome, CNPJ, telefone ou operadora', color: 'warning',
    fields: [
      { id: 'tradeName', label: 'Nome fantasia', required: true },
      { id: 'cnpj', label: 'CNPJ', format: formatCnpj, required: true },
      { id: 'decisionMakerPhone', label: 'Telefone do decisor', format: formatPhone, phone: true },
      { id: 'hrPhone', label: 'Telefone do RH', format: formatPhone, phone: true },
      { id: 'contactPhone', label: 'Telefone do contato', format: formatPhone, phone: true },
      { id: 'contactPerson', label: 'Nome do responsável' },
      { id: 'birthDate', label: 'Nascimento do responsável', format: formatPartialDate, hint: 'dd/mm/aaaa', help: YEAR_HINT, digitsOnly: true },
      ...PLAN_FIELDS,
      NOTES_FIELD,
    ],
  },
};
export const STATUS_LABELS: Record<Status, string> = { CLIENT: 'Já é cliente', LEAD: 'Cliente em potencial' };
export const nameOf = (kind: Kind, c: Contact) => String(kind === 'people' ? c.name : c.tradeName);
export const phonesOf = (kind: Kind, c: Contact): Phone[] => CONTACT_KINDS[kind].fields.filter((f) => f.phone && c[f.id]).map((f) => ({
  label: f.label.replace(/^Telefone d[oe] /, '').replace(/^./, (l) => l.toUpperCase()), number: String(c[f.id]),
}));
/** The CNPJ (company tax ID) tells apart branches with the same name. Empty for people. */
export const cnpjOf = (c: Contact) => (c.cnpj ? formatCnpj(String(c.cnpj)) : '');
/** "Bradesco Saúde, Top Nacional"; empty if nothing was informed. */
export const planOf = (c: Record<string, unknown>) => [c.insurer, c.plan].filter(Boolean).join(', ');
