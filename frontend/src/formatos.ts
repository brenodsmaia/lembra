import dayjs from 'dayjs';

export const dataBr = (iso: string) => dayjs(iso).format('DD/MM/YYYY');

/** "Atrasado há 12 dias". Mesmo texto na agenda, nas listas e na ficha. */
export function atraso(proximoContato: string, hoje: string) {
  const dias = dayjs(hoje).diff(proximoContato, 'day');
  return dias > 0 ? `Atrasado há ${dias} ${dias === 1 ? 'dia' : 'dias'}` : '';
}

export function telefone(texto: string) {
  let n = texto.replace(/\D/g, '').replace(/^0+/, ''); // 011... vira 11...
  if (/^\s*\+55/.test(texto) || (n.length === 13 && n.startsWith('55'))) n = n.slice(2); // número colado com o código do Brasil
  n = n.slice(0, 11);
  if (n.length <= 2) return n;
  const corte = n.length === 11 ? 7 : 6;
  return `(${n.slice(0, 2)}) ${n.slice(2, corte)}${n.length > corte ? `-${n.slice(corte)}` : ''}`;
}

export function cnpj(texto: string) {
  const c = texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14);
  return [c.slice(0, 2), c.slice(2, 5) && `.${c.slice(2, 5)}`, c.slice(5, 8) && `.${c.slice(5, 8)}`,
    c.slice(8, 12) && `/${c.slice(8, 12)}`, c.slice(12) && `-${c.slice(12)}`].join('');
}

/** dd/mm/aaaa enquanto digita; aceita parar em dd/mm. */
export function dataCompleta(texto: string) {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
}
