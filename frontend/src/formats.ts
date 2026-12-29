import dayjs from 'dayjs';

export const formatDate = (iso: string) => dayjs(iso).format('DD/MM/YYYY');

/** "Atrasado há 12 dias", or "Retorno atrasado há 12 dias". Same text in the schedule, the lists and the contact sheet. */
export function overdueText(nextContact: string, today: string, returnDate: string | null) {
  const days = dayjs(today).diff(nextContact, 'day');
  return days > 0 ? `${returnDate ? 'Retorno atrasado' : 'Atrasado'} há ${days} ${days === 1 ? 'dia' : 'dias'}` : '';
}

export function formatPhone(text: string) {
  let n = text.replace(/\D/g, '').replace(/^0+/, ''); // 011... becomes 11...
  if (/^\s*\+55/.test(text) || (n.length === 13 && n.startsWith('55'))) n = n.slice(2); // number pasted with Brazil's country code
  n = n.slice(0, 11);
  if (n.length <= 2) return n;
  const split = n.length === 11 ? 7 : 6;
  return `(${n.slice(0, 2)}) ${n.slice(2, split)}${n.length > split ? `-${n.slice(split)}` : ''}`;
}

export function formatCnpj(text: string) {
  const c = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14);
  return [c.slice(0, 2), c.slice(2, 5) && `.${c.slice(2, 5)}`, c.slice(5, 8) && `.${c.slice(5, 8)}`,
    c.slice(8, 12) && `/${c.slice(8, 12)}`, c.slice(12) && `-${c.slice(12)}`].join('');
}

/** dd/mm/yyyy while typing; stopping at dd/mm is fine. */
export function formatPartialDate(text: string) {
  const n = text.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
}
