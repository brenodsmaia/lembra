import DeleteRounded from '@mui/icons-material/DeleteRounded';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import PhotoCameraRounded from '@mui/icons-material/PhotoCameraRounded';
import TableChartRounded from '@mui/icons-material/TableChartRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TablePagination from '@mui/material/TablePagination';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { api, ErroApi, type Conferencia, type Linha } from '../api';
import { planoDe } from '../cadastros';
import { useAcoes } from '../componentes/acoes';
import { useAvisar } from '../componentes/Avisos';
import { CamposLinha, linhaVazia } from '../componentes/CamposLinha';
import { useIrAoErro } from '../componentes/irAoErro';
import { cnpj, telefone } from '../formatos';

export type Item = { id: number; linha: Linha; duvida: string; incluir: boolean; conferencia?: Conferencia };
type Props = { itens: Item[]; setItens: Dispatch<SetStateAction<Item[]>>; visivel: boolean };

const POR_PAGINA = 25;
let proximoId = 1;
const criar = (linha: Linha, duvida = ''): Item => ({ id: proximoId++, linha: arrumar(linha), duvida, incluir: true });

/** Formata só o que está completo. Número incompleto aparece como foi lido, para comparar com o papel. */
function arrumar(l: Linha): Linha {
  const fone = (t: string) => (/^\d{10,11}$/.test(t.replace(/\D/g, '')) ? telefone(t) : t);
  return {
    ...l, telefone: fone(l.telefone), telefone2: fone(l.telefone2), telefoneDecisor: fone(l.telefoneDecisor), telefoneRh: fone(l.telefoneRh),
    telefoneContato: fone(l.telefoneContato), cnpj: l.cnpj.replace(/[^A-Za-z0-9]/g, '').length === 14 ? cnpj(l.cnpj) : l.cnpj,
  };
}
const temErro = (i: Item) => Object.keys(i.conferencia?.erros ?? {}).length > 0;
function mensagem(e: unknown) {
  if (e instanceof ErroApi && e.campos.linhas) return e.campos.linhas; // ex.: passou de 2000 cadastros
  return e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.';
}

/** Reduz a foto antes de enviar: mais rápido no celular, e tira a localização embutida na imagem. */
async function reduzir(arquivo: File): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo).catch(() => { throw new Error(`Não consegui abrir ${arquivo.name}. Envie em JPG ou PNG.`); });
  const escala = Math.min(1, 2400 / Math.max(imagem.width, imagem.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(imagem.width * escala);
  tela.height = Math.round(imagem.height * escala);
  tela.getContext('2d')!.drawImage(imagem, 0, 0, tela.width, tela.height);
  return new Promise((ok, falhou) => tela.toBlob((b) => (b ? ok(b) : falhou(new Error('Não consegui preparar a foto.'))), 'image/jpeg', 0.88));
}

export function Importar({ itens, setItens, visivel }: Props) {
  const avisar = useAvisar();
  const { recarregar } = useAcoes();
  const { data: opcoes } = useQuery({ queryKey: ['opcoesImportacao'], queryFn: api.opcoesImportacao });
  const [lendo, setLendo] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [digitando, setDigitando] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [pagina, setPagina] = useState(0);
  const escolhidos = itens.filter((i) => i.incluir);
  const comErro = escolhidos.filter(temErro).length;

  // Confere no servidor sempre que os dados mudam ou a tela volta a aparecer. Uma resposta antiga nunca sobrescreve a nova.
  const chave = JSON.stringify(itens.map((i) => i.linha));
  const [conferida, setConferida] = useState('');
  const [erroConferencia, setErroConferencia] = useState('');
  const [vez, setVez] = useState(0); // muda para conferir de novo os mesmos dados
  const conferirDeNovo = () => setVez((n) => n + 1);
  useEffect(() => {
    setConferida('');
    setErroConferencia('');
    if (!itens.length || !visivel) return;
    let cancelado = false;
    const espera = setTimeout(async () => {
      try {
        const { conferencias } = await api.conferir(itens.map((i) => i.linha));
        if (cancelado) return;
        const porId = new Map(itens.map((i, n) => [i.id, conferencias[n]]));
        setItens((atuais) => atuais.map((i) => {
          const conferencia = porId.get(i.id);
          if (!conferencia) return i;
          // Repetido começa desmarcado, e volta a ser marcado se deixar de ser repetido.
          const repetida = !!conferencia.repetida;
          return { ...i, conferencia, incluir: repetida === !!i.conferencia?.repetida ? i.incluir : !repetida };
        }));
        setConferida(chave);
      } catch (e) {
        if (!cancelado) setErroConferencia(mensagem(e));
      }
    }, 400);
    return () => { cancelado = true; clearTimeout(espera); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, visivel, vez]);

  useEffect(() => { // evita fechar a aba e perder o que não foi gravado
    if (!itens.length) return;
    const segurar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [itens.length]);

  async function lerFotos(fotos: File[]) {
    setErro('');
    const falhas: string[] = [];
    for (const [n, foto] of fotos.entries()) {
      setLendo(`Lendo foto ${n + 1} de ${fotos.length}. Pode levar até um minuto.`);
      try {
        const lidas = await api.lerFoto(await reduzir(foto));
        if (!lidas.length) falhas.push(`${foto.name}: nenhum cliente encontrado.`);
        setItens((atuais) => [...atuais, ...lidas.map((l) => criar(l.linha, l.duvida))]);
      } catch (e) {
        falhas.push(`${foto.name}: ${mensagem(e)}`);
      }
    }
    setLendo('');
    setErro(falhas.join(' '));
  }

  async function lerPlanilha([arquivo]: File[]) {
    setErro('');
    setAviso('');
    setLendo('Lendo a planilha.');
    try {
      const { linhas, colunasIgnoradas } = await api.lerPlanilha(arquivo);
      setItens((atuais) => [...atuais, ...linhas.map((l) => criar(l))]);
      if (colunasIgnoradas.length) setAviso(`Colunas que o CRM não usa e ficaram de fora: ${colunasIgnoradas.join(', ')}.`);
    } catch (e) {
      setErro(mensagem(e));
    }
    setLendo('');
  }

  async function gravar() {
    setGravando(true);
    setErro('');
    try {
      const { gravadas, conferencias } = await api.importar(escolhidos.map((i) => i.linha));
      if (gravadas) {
        const ids = new Set(escolhidos.map((i) => i.id));
        setItens((atuais) => atuais.filter((i) => !ids.has(i.id)));
        setPagina(0);
        avisar(gravadas === 1 ? '1 cadastro importado.' : `${gravadas} cadastros importados.`);
        await recarregar();
      } else {
        const porId = new Map(escolhidos.map((i, n) => [i.id, conferencias[n]]));
        setItens((atuais) => atuais.map((i) => ({ ...i, conferencia: porId.get(i.id) ?? i.conferencia })));
      }
    } catch (e) {
      setErro(mensagem(e));
      conferirDeNovo(); // se a conexão caiu depois de gravar, os cadastros aparecem como repetidos
    }
    setGravando(false);
  }

  const mudar = (id: number, parte: Partial<Item>) => setItens((atuais) => atuais.map((i) => (i.id === id ? { ...i, ...parte } : i)));
  function tirar(item: Item) {
    const posicao = itens.indexOf(item);
    setItens((atuais) => atuais.filter((i) => i.id !== item.id));
    avisar(`${item.linha.nome || 'Cadastro sem nome'} saiu da lista.`, () => setItens((atuais) => atuais.toSpliced(posicao, 0, item)));
  }
  const conferindo = conferida !== chave && !erroConferencia;
  const paginaAtual = Math.min(pagina, Math.max(0, Math.ceil(itens.length / POR_PAGINA) - 1));

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" component="h1">Trazer meus clientes</Typography>
        <Typography color="textSecondary">Nada é gravado antes de você conferir.</Typography>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <Origem icone={<PhotoCameraRounded />} titulo="Está no papel"
          texto={opcoes?.fotoLigada === false
            ? 'A leitura de fotos ainda não está ativada neste sistema. Por enquanto, use a digitação rápida.'
            : 'Fotografe o caderno, a agenda ou as fichas. As fotos são enviadas à Anthropic, que faz a leitura por inteligência artificial.'}>
          <BotaoArquivo rotulo="Enviar fotos" aceita="image/*" varios desligado={!opcoes?.fotoLigada || !!lendo} aoEscolher={lerFotos} />
        </Origem>
        <Origem icone={<TableChartRounded />} titulo="Está em planilha" texto="Excel ou CSV. As colunas podem estar em qualquer ordem, desde que tenham título.">
          <BotaoArquivo rotulo="Enviar planilha" aceita=".xlsx,.xls,.csv" desligado={!!lendo} aoEscolher={lerPlanilha} />
          <Button href="/api/importacao/modelo" download>Baixar modelo</Button>
        </Origem>
        <Origem icone={<EditNoteRounded />} titulo="Prefiro digitar" texto="Digite um atrás do outro. Nome e telefone já bastam para uma pessoa.">
          <Button variant="contained" disabled={digitando} onClick={() => setDigitando(true)}>Começar</Button>
        </Origem>
      </Box>
      {lendo && <Box role="status"><Typography sx={{ mb: 1 }}>{lendo}</Typography><LinearProgress /></Box>}
      {erro && <Alert severity="error" onClose={() => setErro('')}>{erro}</Alert>}
      {erroConferencia && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={conferirDeNovo}>Tentar de novo</Button>}>
          Não foi possível conferir a lista. {erroConferencia}
        </Alert>
      )}
      {aviso && <Alert severity="info" onClose={() => setAviso('')}>{aviso}</Alert>}
      {digitando && <Digitacao aoAdicionar={(l) => setItens((atuais) => [...atuais, criar(l)])} aoFechar={() => setDigitando(false)} />}

      {itens.length > 0 && (
        <Card>
          <Stack direction="row" sx={{ p: 2.5, gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Box sx={{ mr: 'auto' }}>
              <Typography variant="h6" component="h2">Conferir ({itens.length})</Typography>
              <Typography variant="body2" color={comErro ? 'error' : 'textSecondary'}>
                {comErro ? `Corrija ou desmarque ${comErro === 1 ? 'o cadastro com pendência' : `os ${comErro} cadastros com pendência`} para importar.` : conferindo ? 'Conferindo os dados.' : 'Abra um cadastro para corrigir os dados.'}
              </Typography>
            </Box>
            <Button color="error" disabled={gravando} onClick={() => {
              const antes = itens;
              setItens([]);
              avisar('Lista descartada.', () => setItens((atuais) => [...antes, ...atuais]));
            }}>Descartar lista</Button>
            <Button variant="contained" loading={gravando} disabled={!escolhidos.length || comErro > 0 || conferida !== chave || !!lendo} onClick={gravar}>
              Importar {escolhidos.length}
            </Button>
          </Stack>
          <div inert={gravando}>{/* durante a gravação, uma correção se perderia */}
            {itens.slice(paginaAtual * POR_PAGINA, (paginaAtual + 1) * POR_PAGINA).map((i) => (
              <LinhaConferencia key={i.id} item={i} aoMudar={(parte) => mudar(i.id, parte)} aoRemover={() => tirar(i)} />
            ))}
          </div>
          {itens.length > POR_PAGINA && (
            <TablePagination component="div" count={itens.length} page={paginaAtual} rowsPerPage={POR_PAGINA} rowsPerPageOptions={[POR_PAGINA]} onPageChange={(_, p) => setPagina(p)} />
          )}
        </Card>
      )}
    </Stack>
  );
}

function Origem({ icone, titulo, texto, children }: { icone: ReactNode; titulo: string; texto: string; children: ReactNode }) {
  return (
    <Card sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Stack direction="row" sx={{ gap: 1, alignItems: 'center', color: 'primary.main' }}>
        {icone}<Typography variant="h6" component="h2" sx={{ color: 'text.primary' }}>{titulo}</Typography>
      </Stack>
      <Typography variant="body2" color="textSecondary" sx={{ flex: 1 }}>{texto}</Typography>
      <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: 'wrap' }}>{children}</Stack>
    </Card>
  );
}

function BotaoArquivo({ rotulo, aceita, varios, desligado, aoEscolher }: { rotulo: string; aceita: string; varios?: boolean; desligado: boolean; aoEscolher: (a: File[]) => void }) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="contained" disabled={desligado} onClick={() => campo.current!.click()}>{rotulo}</Button>
      <input ref={campo} type="file" hidden accept={aceita} multiple={varios} aria-label={rotulo} onChange={(e) => {
        const arquivos = [...(e.target.files ?? [])];
        e.target.value = ''; // permite escolher o mesmo arquivo de novo
        if (arquivos.length) aoEscolher(arquivos);
      }} />
    </>
  );
}

function Digitacao({ aoAdicionar, aoFechar }: { aoAdicionar: (l: Linha) => void; aoFechar: () => void }) {
  const [linha, setLinha] = useState(linhaVazia());
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const irAoErro = useIrAoErro(formulario);
  const focar = () => formulario.current?.querySelector<HTMLInputElement>('[name=nome]')?.focus();
  useEffect(focar, []);
  return (
    <Card component="form" ref={formulario} noValidate sx={{ p: 2.5 }} onSubmit={async (e: React.FormEvent) => {
      e.preventDefault();
      setEnviando(true);
      try {
        const { conferencias: [c] } = await api.conferir([linha]);
        setErros(c.erros);
        if (!Object.keys(c.erros).length) {
          aoAdicionar(linha);
          setLinha({ ...linhaVazia(linha.tipo), situacao: linha.situacao }); // mantém tipo e situação para o próximo
          focar();
        } else irAoErro();
      } catch (erro) {
        setErros({ nome: mensagem(erro) });
        irAoErro();
      }
      setEnviando(false);
    }}>
      <Typography variant="h6" component="h2" sx={{ mb: 2 }}>Digitação rápida</Typography>
      <CamposLinha linha={linha} erros={erros} aoMudar={(l) => {
        const mudou = (c: string) => l[c as keyof Linha] !== linha[c as keyof Linha];
        setLinha(l);
        setErros((atuais) => Object.fromEntries(Object.entries(atuais).filter(([c]) => !mudou(c))));
      }} />
      <Stack direction="row" sx={{ gap: 1, mt: 2, alignItems: 'center' }}>
        <Button type="submit" variant="contained" loading={enviando}>Adicionar à lista</Button>
        <Button onClick={aoFechar}>Fechar</Button>
        <Typography variant="body2" color="textSecondary">Enter também adiciona.</Typography>
      </Stack>
    </Card>
  );
}

function LinhaConferencia({ item, aoMudar, aoRemover }: { item: Item; aoMudar: (p: Partial<Item>) => void; aoRemover: () => void }) {
  const [aberta, setAberta] = useState(false);
  const { linha, conferencia: c } = item;
  const nome = linha.nome || 'Sem nome';
  const fone = linha.tipo === 'PESSOA' ? linha.telefone : linha.telefoneDecisor || linha.telefoneContato || linha.telefoneRh;
  const erros = Object.values(c?.erros ?? {});
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', px: { xs: 1, sm: 2 }, py: 1 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Checkbox checked={item.incluir} onChange={(e) => aoMudar({ incluir: e.target.checked })} slotProps={{ input: { 'aria-label': `Importar ${nome}` } }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{nome}</Typography>
            <Chip size="small" color={linha.tipo === 'PESSOA' ? 'info' : 'warning'} variant="outlined" label={linha.tipo === 'PESSOA' ? 'Pessoa' : 'Empresa'} />
            {fone && <Typography variant="body2" color="textSecondary">{fone}</Typography>}
            {planoDe(linha) && <Typography variant="body2" color="textSecondary">{planoDe(linha)}</Typography>}
          </Stack>
          {erros.length > 0 && <Typography variant="body2" color="error">{erros.join(' ')}</Typography>}
          {c?.repetida && <Typography variant="body2" color="warning">{c.repetida}. Marque só se quiser duplicar.</Typography>}
          {item.duvida && <Typography variant="body2" color="textSecondary">Confira no papel: {item.duvida}</Typography>}
        </Box>
        <Button size="small" aria-expanded={aberta} aria-label={`${aberta ? 'Fechar' : 'Corrigir'} ${nome}`} onClick={() => setAberta(!aberta)}>{aberta ? 'Fechar' : 'Corrigir'}</Button>
        <IconButton size="small" aria-label={`Tirar ${nome} da lista`} onClick={aoRemover}><DeleteRounded /></IconButton>
      </Stack>
      <Collapse in={aberta} unmountOnExit>
        <Box sx={{ p: 2 }}><CamposLinha linha={linha} erros={c?.erros ?? {}} aoMudar={(l) => aoMudar({ linha: l })} /></Box>
      </Collapse>
    </Box>
  );
}
