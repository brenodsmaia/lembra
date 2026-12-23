import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { api, ErroApi, type Cadastro, type Situacao, type Tipo } from '../api';
import { CADASTROS, nomeDe, planoDe, SITUACOES } from '../cadastros';
import { atraso, dataBr, telefone } from '../formatos';
import { useAcoes } from './acoes';
import { useAvisar } from './Avisos';
import { CampoData } from './CampoData';
import { CampoTexto } from './CampoTexto';
import { ExcluirVarios } from './ExcluirVarios';
import { Falha } from './Falha';
import { useIrAoErro } from './irAoErro';

export type Aberto = { tipo: Tipo; id: number | null };
type Valores = Record<string, string | null>;
type Fechar = { current: () => void };

/** Painel lateral com a ficha da pessoa ou empresa. No celular ocupa a tela toda. */
export function Ficha({ aberta, aoFechar }: { aberta: Aberto | null; aoFechar: () => void }) {
  const [ultima, setUltima] = useState(aberta); // continua desenhada enquanto o painel desliza para fora
  if (aberta && (aberta.tipo !== ultima?.tipo || aberta.id !== ultima.id)) setUltima(aberta);
  const pedirParaFechar: Fechar = useRef(aoFechar);
  const mostrar = aberta ?? ultima;
  return (
    <Drawer
      anchor="right" open={!!aberta} onClose={() => pedirParaFechar.current()}
      slotProps={{
        transition: { onExited: () => setUltima(null) },
        paper: { 'aria-labelledby': 'titulo-ficha', role: 'dialog', sx: { width: { xs: '100%', sm: 460 }, borderRadius: { sm: '20px 0 0 20px' } } },
      }}
    >
      {mostrar && <Carregar key={`${mostrar.tipo}-${mostrar.id}`} {...mostrar} aoFechar={aoFechar} pedirParaFechar={pedirParaFechar} />}
    </Drawer>
  );
}

type PropsFicha = Aberto & { aoFechar: () => void; pedirParaFechar: Fechar };

function Carregar({ tipo, id, aoFechar, pedirParaFechar }: PropsFicha) {
  const { data, error, refetch } = useQuery({ queryKey: ['cadastro', tipo, id], queryFn: () => api.ver(tipo, id!), enabled: id !== null, gcTime: 0 });
  useEffect(() => { pedirParaFechar.current = aoFechar; });
  if (id === null || data) return <Campos tipo={tipo} cadastro={data ?? null} aoFechar={aoFechar} pedirParaFechar={pedirParaFechar} />;
  return (
    <Stack spacing={2} sx={{ p: 3 }}>
      <Topo titulo={CADASTROS[tipo].editar} aoFechar={aoFechar} />
      {error ? <Falha erro={error} tentar={refetch} /> : <CircularProgress aria-label="Carregando" />}
    </Stack>
  );
}

function Topo({ titulo, aoFechar }: { titulo: string; aoFechar: () => void }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1 }}>
      <Typography id="titulo-ficha" variant="h5" component="h2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{titulo}</Typography>
      <IconButton aria-label="Fechar" onClick={aoFechar} sx={{ mt: -0.5, mr: -1 }}><CloseRounded /></IconButton>
    </Stack>
  );
}

/** Data que o último contato assume sozinho em cadastro novo, enquanto a pessoa não escolher outra. */
const contatoSugerido = (v: Valores) => (v.situacao === 'POTENCIAL' ? dayjs().format('YYYY-MM-DD') : v.dataPlano);

type PropsCampos = { tipo: Tipo; cadastro: Cadastro | null; aoFechar: () => void; pedirParaFechar: Fechar };

/** Cadastro novo tem botão de cadastrar. Cadastro existente salva sozinho ao sair de cada campo. */
function Campos({ tipo, cadastro, aoFechar, pedirParaFechar }: PropsCampos) {
  const config = CADASTROS[tipo];
  const { recarregar } = useAcoes();
  const avisar = useAvisar();
  const [inicial] = useState<Valores>(() => ({
    ...Object.fromEntries(config.campos.map((c) => {
      const texto = String(cadastro?.[c.id] ?? '');
      return [c.id, c.formato ? c.formato(texto) : texto];
    })),
    situacao: cadastro?.situacao ?? 'CLIENTE',
    dataPlano: cadastro?.dataPlano ?? null,
    ultimoContato: cadastro?.ultimoContato ?? null,
  }));
  const [v, setV] = useState(inicial);
  const atual = useRef(inicial); // sempre o valor mais novo, mesmo antes de a tela redesenhar
  const salvo = useRef(JSON.stringify(inicial));
  const fila = useRef<Promise<unknown>>(Promise.resolve()); // um salvamento por vez, na ordem
  const naTela = useRef(true);
  const descartar = useRef(false);
  const [estado, setEstado] = useState<'parado' | 'salvando' | 'salvo' | 'erro'>('parado');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const irAoErro = useIrAoErro(formulario);
  const mudou = () => JSON.stringify(atual.current) !== salvo.current;
  const hoje = dayjs().format('YYYY-MM-DD');

  function mudar(novos: Valores) {
    atual.current = { ...atual.current, ...novos };
    setV(atual.current);
    setErros((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !(c in novos))));
  }

  /** Em cadastro novo, o último contato acompanha a situação e a data do plano, sem trocar o que a pessoa escolheu. */
  function mudarAcompanhamento(novos: Valores) {
    const antes = atual.current;
    const segue = !cadastro && antes.ultimoContato === contatoSugerido(antes);
    mudar({ ...novos, ...(segue && { ultimoContato: contatoSugerido({ ...antes, ...novos }) }) });
  }

  /** Grava o que mudou. Devolve false se algo ficou sem salvar. */
  function salvar(): Promise<boolean> {
    const vez = fila.current.then(async () => {
      const dados = atual.current;
      const texto = JSON.stringify(dados);
      if (cadastro && texto === salvo.current) {
        setEstado((e) => (e === 'erro' ? 'salvo' : e)); // voltou ao valor que já estava salvo
        setErroGeral('');
        return true;
      }
      setEstado('salvando');
      setErroGeral('');
      try {
        await api.salvar(tipo, cadastro?.id ?? null, dados);
        salvo.current = texto;
        setErros({});
        setEstado('salvo');
        void recarregar();
        return true;
      } catch (e) {
        const campos = e instanceof ErroApi ? e.campos : {};
        const mensagem = e instanceof Error ? e.message : 'Não foi possível salvar.';
        setErros(campos);
        if (!Object.keys(campos).length) setErroGeral(mensagem);
        setEstado('erro');
        if (!naTela.current) avisar(`A última mudança em ${nomeDe(tipo, cadastro!)} não foi salva. ${Object.values(campos)[0] ?? mensagem}`);
        return false;
      }
    });
    fila.current = vez;
    return vez;
  }
  const salvarSozinho = () => { if (cadastro) void salvar(); };

  async function cadastrar() {
    if (estado === 'salvando') return;
    if (!await salvar()) return irAoErro();
    descartar.current = true;
    avisar('Cadastro salvo.');
    aoFechar();
  }

  async function fechar() {
    if (cadastro ? !await salvar() : mudou()) {
      if (!window.confirm(cadastro ? 'A última mudança não foi salva. Fechar mesmo assim?' : 'Este cadastro ainda não foi salvo. Fechar e descartar?')) return;
    }
    descartar.current = true;
    aoFechar();
  }
  useEffect(() => { pedirParaFechar.current = () => void fechar(); });

  // Saiu pelo botão Voltar: salva o que faltava.
  const aoSair = useRef(() => {});
  aoSair.current = () => { if (cadastro && !descartar.current && mudou()) void salvar(); };
  useEffect(() => {
    naTela.current = true;
    return () => { naTela.current = false; aoSair.current(); };
  }, []);

  const telefones = cadastro ? config.campos.filter((c) => c.telefone && cadastro[c.id]) : [];
  const campoData = (campo: 'dataPlano' | 'ultimoContato', rotulo: string, dica?: string) => (
    <CampoData
      valor={v[campo]} rotulo={rotulo} descricao={rotulo.toLowerCase()} erro={erros[campo]} dica={dica}
      aoMudar={async (iso) => {
        if (campo === 'dataPlano') mudarAcompanhamento({ dataPlano: iso });
        else mudar({ ultimoContato: iso });
        salvarSozinho();
        return true;
      }}
    />
  );

  return (
    <form
      ref={formulario} noValidate style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
      onSubmit={(e) => { e.preventDefault(); if (cadastro) void salvar(); else void cadastrar(); }}
      onBlur={(e) => {
        const campo = e.target.closest('.MuiFormControl-root');
        // Só ao sair do campo: listas e calendários abertos ficam fora do formulário e não contam.
        if (campo && formulario.current!.contains(campo) && !campo.contains(e.relatedTarget)) salvarSozinho();
      }}
    >
      <Box sx={{ p: 3, pb: 2 }}>
        <Topo titulo={cadastro ? v[tipo === 'pessoas' ? 'nome' : 'nomeFantasia'] || config.editar : config.novo} aoFechar={() => void fechar()} />
        {cadastro && (
          <>
            <Typography color="textSecondary">{planoDe(v) || 'Plano não informado'}</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
              {telefones.map((c) => (
                <Chip key={c.id} component="a" clickable color="primary" variant="outlined" icon={<PhoneRounded />} href={`tel:+55${cadastro[c.id]}`}
                  label={telefone(String(cadastro[c.id]))} aria-label={`Ligar para ${c.rotulo.toLowerCase()}, ${telefone(String(cadastro[c.id]))}`} />
              ))}
            </Stack>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 2, mt: 2 }}>
              <Button variant="contained" startIcon={<CheckRounded />} disabled={v.ultimoContato === hoje}
                onClick={() => { mudar({ ultimoContato: hoje }); void salvar(); }}>Falei hoje</Button>
              <Typography variant="body2" color={cadastro.proximoContato < hoje ? 'error' : 'textSecondary'}>{atraso(cadastro.proximoContato, hoje) || `Próximo contato em ${dataBr(cadastro.proximoContato)}`}</Typography>
            </Stack>
          </>
        )}
      </Box>
      <Divider />
      <Stack spacing={2.5} sx={{ p: 3, flex: 1, overflowY: 'auto' }}>
        {config.campos.map((c, i) => (
          <CampoTexto
            key={c.id} opcoes={c.opcoes} label={c.rotulo} required={c.obrigatorio} autoFocus={i === 0 && !cadastro} placeholder={c.dica}
            value={v[c.id] ?? ''} error={!!erros[c.id]} helperText={erros[c.id] ?? c.ajuda} type={c.telefone ? 'tel' : 'text'}
            aoMudar={(t) => mudar({ [c.id]: c.formato ? c.formato(t) : t })}
            {...(c.soNumeros && { slotProps: { htmlInput: { inputMode: 'numeric' } } })}
          />
        ))}
        <ToggleButtonGroup
          exclusive fullWidth color="primary" value={v.situacao} aria-label="Situação"
          onChange={(_, s: Situacao | null) => { if (s) { mudarAcompanhamento({ situacao: s }); salvarSozinho(); } }}
        >
          {(Object.keys(SITUACOES) as Situacao[]).map((s) => <ToggleButton key={s} value={s}>{SITUACOES[s]}</ToggleButton>)}
        </ToggleButtonGroup>
        {v.situacao === 'CLIENTE' && campoData('dataPlano', 'Data de geração do plano')}
        {campoData('ultimoContato', 'Data do último contato', 'O próximo lembrete é contado a partir desta data.')}
        {cadastro && <Button color="error" sx={{ alignSelf: 'flex-start' }} onClick={() => setExcluindo(true)}>Excluir cadastro</Button>}
      </Stack>
      <Divider />
      <Box sx={{ px: 3, py: 2 }}>
        {erroGeral && (
          <Alert severity="error" sx={{ mb: 1 }} action={cadastro && <Button color="inherit" size="small" onClick={() => void salvar()}>Tentar de novo</Button>}>{erroGeral}</Alert>
        )}
        {cadastro ? (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, minHeight: 36 }}>
            <Typography variant="body2" role="status" color={estado === 'erro' ? 'error' : 'textSecondary'} sx={{ flex: 1 }}>
              {{ parado: 'O que você mudar é salvo sozinho.', salvando: 'Salvando...', salvo: 'Tudo salvo.', erro: 'Ainda não salvo. Confira o que está em vermelho.' }[estado]}
            </Typography>
            {JSON.stringify(v) !== JSON.stringify(inicial) && <Button size="small" onClick={() => { mudar(inicial); void salvar(); }}>Desfazer mudanças</Button>}
          </Stack>
        ) : <Button type="submit" variant="contained" size="large" fullWidth loading={estado === 'salvando'}>Cadastrar</Button>}
      </Box>
      {excluindo && cadastro && (
        <ExcluirVarios tipo={tipo} cadastros={[cadastro]} aoFechar={() => setExcluindo(false)} aoExcluir={() => { descartar.current = true; aoFechar(); }} />
      )}
    </form>
  );
}
