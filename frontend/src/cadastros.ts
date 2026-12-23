import type { Cadastro, Fone, Situacao, Tipo } from './api';
import { cnpj, dataCompleta, telefone } from './formatos';

type Campo = { id: string; rotulo: string; formato?: (t: string) => string; obrigatorio?: boolean; dica?: string; ajuda?: string; telefone?: boolean; soNumeros?: boolean; opcoes?: string[] };

const AJUDA_ANO = 'Se não souber o ano, deixe só dia e mês.';
/** Sugestões do campo Operadora. Dá para digitar qualquer outra. */
const OPERADORAS = ['Amil', 'Assim Saúde', 'Bradesco Saúde', 'Care Plus', 'Hapvida', 'NotreDame Intermédica', 'Omint', 'Porto Saúde', 'Prevent Senior', 'SulAmérica', 'Unimed'];
const CAMPOS_PLANO: Campo[] = [
  { id: 'operadora', rotulo: 'Operadora', dica: 'Ex.: Bradesco Saúde', opcoes: OPERADORAS },
  { id: 'plano', rotulo: 'Plano', dica: 'Ex.: Top Nacional' },
];

/** Para criar um campo novo no formulário, inclua uma linha aqui (e o campo no back-end). */
export const CADASTROS: Record<Tipo, {
  titulo: string; novo: string; editar: string; vazio: string; busca: string; cor: 'info' | 'warning'; campos: Campo[];
}> = {
  pessoas: {
    titulo: 'Pessoas', novo: 'Nova pessoa', editar: 'Editar pessoa', vazio: 'Nenhuma pessoa cadastrada ainda.',
    busca: 'Buscar por nome, telefone ou operadora', cor: 'info',
    campos: [
      { id: 'nome', rotulo: 'Nome', obrigatorio: true },
      { id: 'telefone', rotulo: 'Telefone', formato: telefone, obrigatorio: true, telefone: true },
      { id: 'telefone2', rotulo: 'Telefone 2', formato: telefone, telefone: true },
      { id: 'nascimento', rotulo: 'Data de nascimento', formato: dataCompleta, dica: 'dd/mm/aaaa', ajuda: AJUDA_ANO, soNumeros: true },
      ...CAMPOS_PLANO,
    ],
  },
  empresas: {
    titulo: 'Empresas', novo: 'Nova empresa', editar: 'Editar empresa', vazio: 'Nenhuma empresa cadastrada ainda.',
    busca: 'Buscar por nome, CNPJ, telefone ou operadora', cor: 'warning',
    campos: [
      { id: 'nomeFantasia', rotulo: 'Nome fantasia', obrigatorio: true },
      { id: 'cnpj', rotulo: 'CNPJ', formato: cnpj, obrigatorio: true },
      { id: 'telefoneDecisor', rotulo: 'Telefone do decisor', formato: telefone, telefone: true },
      { id: 'telefoneRh', rotulo: 'Telefone do RH', formato: telefone, telefone: true },
      { id: 'telefoneContato', rotulo: 'Telefone do contato', formato: telefone, telefone: true },
      { id: 'responsavel', rotulo: 'Nome do responsável' },
      { id: 'nascimento', rotulo: 'Nascimento do responsável', formato: dataCompleta, dica: 'dd/mm/aaaa', ajuda: AJUDA_ANO, soNumeros: true },
      ...CAMPOS_PLANO,
    ],
  },
};
export const SITUACOES: Record<Situacao, string> = { CLIENTE: 'Já é cliente', POTENCIAL: 'Cliente em potencial' };
export const nomeDe = (tipo: Tipo, c: Cadastro) => String(tipo === 'pessoas' ? c.nome : c.nomeFantasia);
export const telefonesDe = (tipo: Tipo, c: Cadastro): Fone[] => CADASTROS[tipo].campos.filter((f) => f.telefone && c[f.id]).map((f) => ({
  rotulo: f.rotulo.replace(/^Telefone d[oe] /, '').replace(/^./, (l) => l.toUpperCase()), numero: String(c[f.id]),
}));
/** O CNPJ separa filiais com o mesmo nome. Vazio para pessoas. */
export const cnpjDe = (c: Cadastro) => (c.cnpj ? cnpj(String(c.cnpj)) : '');
/** "Bradesco Saúde, Top Nacional"; vazio se nada foi informado. */
export const planoDe = (c: Record<string, unknown>) => [c.operadora, c.plano].filter(Boolean).join(', ');
