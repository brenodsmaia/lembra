// Tudo que fala com o back-end passa por aqui.
export type Situacao = 'CLIENTE' | 'POTENCIAL';
export type Tipo = 'pessoas' | 'empresas';
/** "vencida" é marcada aqui no front quando o servidor pede para entrar de novo. */
export type Corretor = { id: number; nome: string; email: string; vencida?: boolean };
export type Periodos = { mesesPessoas: number; mesesEmpresas: number };

/** Pessoa ou empresa. Os campos próprios de cada uma estão em cadastros.ts. */
export type Cadastro = {
  id: number;
  situacao: Situacao;
  dataPlano: string | null;
  ultimoContato: string;
  proximoContato: string;
  [campo: string]: string | number | null;
};
export type Filtro = 'TODOS' | 'ATRASADOS' | 'CLIENTES' | 'POTENCIAIS';
export type Fone = { rotulo: string; numero: string };
export type Tarefa = {
  data: string;
  tipo: 'ANIVERSARIO' | 'CONTATO';
  origem: 'PESSOA' | 'EMPRESA';
  cadastroId: number;
  titulo: string;
  empresa: string | null;
  responsavel: string | null;
  situacao: Situacao;
  dataPlano: string | null;
  ultimoContato: string;
  atrasadoDesde: string | null;
  operadora: string | null;
  plano: string | null;
  idade: number | null;
  telefones: Fone[];
};
export type Agenda = { hoje: string; semCadastros: boolean; tarefas: Tarefa[] };

/** Um cadastro em conferência na importação. Datas em dd/mm/aaaa. */
export type Linha = {
  tipo: 'PESSOA' | 'EMPRESA'; situacao: Situacao;
  nome: string; telefone: string; telefone2: string; cnpj: string; telefoneDecisor: string; telefoneRh: string; telefoneContato: string;
  responsavel: string; nascimento: string; dataPlano: string; ultimoContato: string; operadora: string; plano: string;
};
export type Conferencia = { erros: Record<string, string>; repetida: string | null };

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string, public campos: Record<string, string> = {}) {
    super(mensagem);
  }
}

let aoVencerSessao = () => {};
/** Define o que fazer quando o servidor pede para entrar de novo (veja main.tsx). */
export const quandoSessaoVencer = (acao: () => void) => { aoVencerSessao = acao; };

async function chamar<T>(metodo: string, url: string, corpo?: unknown): Promise<T> {
  const csrf = /(?:^|; )XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1];
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method: metodo,
      headers: {
        ...(corpo !== undefined && !(corpo instanceof FormData) && { 'Content-Type': 'application/json' }),
        ...(csrf && { 'X-XSRF-TOKEN': decodeURIComponent(csrf) }),
      },
      body: corpo === undefined || corpo instanceof FormData ? corpo : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor. Tente de novo.');
  }
  const texto = await resposta.text();
  if (resposta.ok) return (texto ? JSON.parse(texto) : undefined) as T;
  if (resposta.status === 401 && url !== '/api/acesso/eu') {
    aoVencerSessao();
    throw new ErroApi(401, 'Foi preciso entrar de novo. Agora é só repetir o que você estava fazendo.');
  }
  let erro: { mensagem?: string; campos?: Record<string, string> } = {};
  try { erro = JSON.parse(texto); } catch { /* resposta sem JSON */ }
  throw new ErroApi(resposta.status, erro.mensagem ?? (resposta.status === 404 ? 'Cadastro não encontrado.' : 'Algo deu errado. Tente de novo.'), erro.campos);
}

function arquivo(conteudo: Blob) {
  const dados = new FormData();
  dados.append('arquivo', conteudo);
  return dados;
}

export const api = {
  // null = ninguém logado
  eu: () => chamar<Corretor>('GET', '/api/acesso/eu').catch((e: ErroApi) => { if (e.status === 401) return null; throw e; }),
  entrar: (d: { email: string; senha: string }) => chamar<Corretor>('POST', '/api/acesso/entrar', d),
  cadastrar: (d: { nome: string; email: string; senha: string }) => chamar<Corretor>('POST', '/api/acesso/cadastro', d),
  sair: () => chamar<void>('POST', '/api/acesso/sair'),

  agenda: (de: string, ate: string) => chamar<Agenda>('GET', `/api/agenda?de=${de}&ate=${ate}`),
  periodos: () => chamar<Periodos>('GET', '/api/periodos'),
  salvarPeriodos: (p: Periodos) => chamar<Periodos>('PUT', '/api/periodos', p),
  criarExemplos: () => chamar<void>('POST', '/api/exemplos'),

  listar: (tipo: Tipo, busca: string, filtro: Filtro, pagina: number) =>
    chamar<{ itens: Cadastro[]; total: number }>('GET', `/api/${tipo}?${new URLSearchParams({ busca, filtro, pagina: String(pagina) })}`),
  ver: (tipo: Tipo, id: number) => chamar<Cadastro>('GET', `/api/${tipo}/${id}`),
  salvar: (tipo: Tipo, id: number | null, dados: Record<string, unknown>) =>
    id ? chamar<Cadastro>('PUT', `/api/${tipo}/${id}`, dados) : chamar<Cadastro>('POST', `/api/${tipo}`, dados),
  excluir: (tipo: Tipo, id: number) => chamar<void>('DELETE', `/api/${tipo}/${id}`),
  registrarContato: (tipo: Tipo, id: number, data: string) => chamar<Cadastro>('PUT', `/api/${tipo}/${id}/ultimo-contato`, { data }),
  darParabens: (tipo: Tipo, id: number) => chamar<void>('PUT', `/api/${tipo}/${id}/parabens`),
  desfazerParabens: (tipo: Tipo, id: number) => chamar<void>('DELETE', `/api/${tipo}/${id}/parabens`),

  opcoesImportacao: () => chamar<{ fotoLigada: boolean }>('GET', '/api/importacao'),
  lerPlanilha: (a: File) => chamar<{ linhas: Linha[]; colunasIgnoradas: string[] }>('POST', '/api/importacao/planilha', arquivo(a)),
  lerFoto: (foto: Blob) => chamar<{ linha: Linha; duvida: string }[]>('POST', '/api/importacao/foto', arquivo(foto)),
  conferir: (linhas: Linha[]) => chamar<{ conferencias: Conferencia[] }>('POST', '/api/importacao/conferir', { linhas }),
  importar: (linhas: Linha[]) => chamar<{ gravadas: number; conferencias: Conferencia[] }>('POST', '/api/importacao', { linhas }),
};
