import BusinessRounded from '@mui/icons-material/BusinessRounded';
import CakeRounded from '@mui/icons-material/CakeRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Tarefa, type Tipo } from '../api';
import { planoDe, SITUACOES } from '../cadastros';
import { useAcoes } from '../componentes/acoes';
import { Falha } from '../componentes/Falha';
import type { Aberto } from '../componentes/Ficha';
import { Lembretes } from '../componentes/Lembretes';
import { Ligar } from '../componentes/Ligar';
import { useTelaLarga } from '../componentes/telaLarga';
import { atraso, dataBr } from '../formatos';

type Abrir = (a: Aberto) => void;
const ISO = 'YYYY-MM-DD';
const POR_VEZ = 10;
const tipoDe = (t: Tarefa): Tipo => (t.origem === 'PESSOA' ? 'pessoas' : 'empresas');
const corDe = (t: Tarefa) => (t.tipo === 'ANIVERSARIO' ? 'secondary' : t.origem === 'PESSOA' ? 'info' : 'warning');
const chaveDe = (t: Tarefa) => `${t.tipo}-${t.origem}-${t.cadastroId}`;

export function Agenda({ abrir }: { abrir: Abrir }) {
  const larga = useTelaLarga();
  const [hoje, setHoje] = useState(() => dayjs().format(ISO));
  const [aba, setAba] = useState<'hoje' | 'mes'>('hoje'); // só no celular
  const [outroDia, setOutroDia] = useState<string | null>(null); // null = hoje
  const [outroMes, setOutroMes] = useState<dayjs.Dayjs | null>(null); // null = mês atual
  const [lembretes, setLembretes] = useState(false);
  const dia = outroDia ?? hoje;
  useEffect(() => { // tela deixada aberta de um dia para o outro
    const virarDia = () => setHoje(dayjs().format(ISO));
    window.addEventListener('focus', virarDia);
    document.addEventListener('visibilitychange', virarDia);
    return () => { window.removeEventListener('focus', virarDia); document.removeEventListener('visibilitychange', virarDia); };
  }, []);

  const mes = <Mes mes={outroMes ?? dayjs(hoje).startOf('month')} mudarMes={setOutroMes} dia={dia} escolher={(d) => setOutroDia(d === hoje ? null : d)} />;
  const voltar = () => { setOutroDia(null); setOutroMes(null); };
  return (
    <>
      {larga ? (
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h5" component="h1">Agenda</Typography>
            <Button variant="outlined" startIcon={<TuneRounded />} onClick={() => setLembretes(true)} sx={{ minHeight: 44, px: 2.5 }}>Lembretes</Button>
          </Stack>
          <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <Dia key={dia} dia={dia} abrir={abrir} voltar={voltar} />
            <Box sx={{ position: 'sticky', top: 88, maxHeight: 'calc(100vh - 104px)', overflowY: 'auto', borderRadius: '20px' }}>{mes}</Box>
          </Box>
        </Stack>
      ) : (
        <>
          <Typography component="h1" sx={visuallyHidden}>Agenda</Typography>
          <Stack direction="row" sx={{ alignItems: 'center', mx: -2, mt: -3, mb: 1.5, px: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
            <Tabs value={aba} onChange={(_, a) => setAba(a)} variant="fullWidth" aria-label="Agenda" sx={{ flex: 1 }}>
              <Tab value="hoje" label="Hoje" id="aba-hoje" aria-controls="painel-agenda" />
              <Tab value="mes" label="Mês" id="aba-mes" aria-controls="painel-agenda" />
            </Tabs>
            <IconButton aria-label="Lembretes" onClick={() => setLembretes(true)} sx={{ width: 48, height: 48 }}><TuneRounded /></IconButton>
          </Stack>
          <Stack spacing={2} role="tabpanel" id="painel-agenda" aria-labelledby={`aba-${aba}`}>
            {aba === 'mes' && mes}
            <Dia key={`${aba}-${dia}`} dia={aba === 'hoje' ? hoje : dia} abrir={abrir} voltar={aba === 'mes' ? voltar : undefined} />
          </Stack>
        </>
      )}
      {lembretes && <Lembretes aoFechar={() => setLembretes(false)} />}
    </>
  );
}

function Dia({ dia, abrir, voltar }: { dia: string; abrir: Abrir; voltar?: () => void }) {
  const { executar } = useAcoes();
  const [criando, setCriando] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: ['agenda', dia, dia], queryFn: () => api.agenda(dia, dia) });
  const ehHoje = dia === (data?.hoje ?? dayjs().format(ISO));
  const tarefas = data?.tarefas ?? [];
  const grupos = ehHoje ? [
    { titulo: 'Aniversários', resumo: (n: number) => `${n} ${n === 1 ? 'aniversário' : 'aniversários'}`, itens: tarefas.filter((t) => t.tipo === 'ANIVERSARIO') },
    { titulo: 'Atrasados', resumo: (n: number) => `${n} ${n === 1 ? 'atrasado' : 'atrasados'}`, itens: tarefas.filter((t) => t.atrasadoDesde) },
    { titulo: 'Para hoje', resumo: (n: number) => `${n} para hoje`, itens: tarefas.filter((t) => t.tipo === 'CONTATO' && !t.atrasadoDesde) },
  ].filter((g) => g.itens.length) : [];
  const titulo = dayjs(dia).format('dddd, D [de] MMMM').replace('-feira', '');
  return (
    <Stack component="section" spacing={1.5} aria-label={ehHoje ? 'Para fazer hoje' : `Para fazer em ${dataBr(dia)}`} sx={{ minWidth: 0 }}>
      {ehHoje ? !!tarefas.length && (
        <Typography component="h2" sx={{ fontWeight: 600 }}><span role="status">{grupos.map((g) => g.resumo(g.itens.length)).join(', ')}</span></Typography>
      ) : (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography component="h2" sx={{ fontWeight: 600 }}>{titulo[0].toUpperCase() + titulo.slice(1)}{!!tarefas.length && `: ${tarefas.length} para falar`}</Typography>
          {voltar && <Button onClick={voltar} sx={{ minHeight: 44, flexShrink: 0 }}>Voltar para hoje</Button>}
        </Stack>
      )}
      {error && <Falha erro={error} tentar={refetch} />}
      {!data && !error && <Card sx={{ p: 2 }}>{[1, 2, 3].map((n) => <Skeleton key={n} height={110} />)}</Card>}
      {data?.semCadastros && (
        <Card sx={{ p: 2.5 }}>
          <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <Typography color="textSecondary">Cadastre sua primeira pessoa ou empresa para montar a agenda.</Typography>
            <Button variant="contained" onClick={() => abrir({ tipo: 'pessoas', id: null })}>Nova pessoa</Button>
            <Button variant="outlined" component={Link} to="/importar">Trazer meus clientes</Button>
            <Button loading={criando} onClick={async () => { setCriando(true); await executar(api.criarExemplos); setCriando(false); }}>Ver com cadastros de exemplo</Button>
          </Stack>
        </Card>
      )}
      {data && !data.semCadastros && !tarefas.length && (
        <Card sx={{ p: 2.5 }}><Typography color="textSecondary">{ehHoje ? 'Tudo em dia. Nada pendente para hoje.' : 'Nada previsto para este dia.'}</Typography></Card>
      )}
      {data && (ehHoje ? grupos.map((g) => <Grupo key={g.titulo} titulo={g.titulo} tarefas={g.itens} hoje={data.hoje} abrir={abrir} />)
        : !!tarefas.length && <Grupo tarefas={tarefas} hoje={data.hoje} abrir={abrir} />)}
    </Stack>
  );
}

/** Mostra poucas tarefas por vez: uma lista enorme desanima e deixa a tela lenta. */
function Grupo({ titulo, tarefas, hoje, abrir }: { titulo?: string; tarefas: Tarefa[]; hoje: string; abrir: Abrir }) {
  const [limite, setLimite] = useState(POR_VEZ);
  const faltam = tarefas.length - limite;
  return (
    <Box>
      {titulo && <Typography component="h3" variant="body2" color="textSecondary" sx={{ fontWeight: 500, px: 0.5, pb: 0.5 }}>{titulo} <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{tarefas.length}</Box></Typography>}
      <Card>
        {tarefas.slice(0, limite).map((t) => <ItemTarefa key={chaveDe(t)} t={t} hoje={hoje} abrir={abrir} />)}
        {faltam > 0 && <Button fullWidth onClick={() => setLimite(limite + POR_VEZ)} sx={{ minHeight: 48, borderRadius: 0, borderTop: 1, borderColor: 'divider' }}>Mostrar mais ({faltam === 1 ? 'falta 1' : `faltam ${faltam}`})</Button>}
      </Card>
    </Box>
  );
}

function ItemTarefa({ t, hoje, abrir }: { t: Tarefa; hoje: string; abrir: Abrir }) {
  const { mudarContato, darParabens } = useAcoes();
  const tipo = tipoDe(t);
  const cor = corDe(t);
  const contato = t.tipo === 'CONTATO';
  const Icone = !contato ? CakeRounded : t.origem === 'PESSOA' ? PersonRounded : BusinessRounded;
  const [salvando, setSalvando] = useState(false); // segura o botão até a lista atualizar
  async function registrar(acao: () => Promise<boolean>) {
    setSalvando(true);
    await acao();
    setSalvando(false);
  }
  const atrasado = t.atrasadoDesde && atraso(t.atrasadoDesde, hoje);
  const motivo = contato ? atrasado || `Último contato em ${dataBr(t.ultimoContato)}`
    : `${t.idade ? `Faz ${t.idade} ${t.idade === 1 ? 'ano' : 'anos'}` : 'Aniversário'}${t.data === hoje ? ' hoje' : ''}`;
  const falarCom = contato && t.responsavel ? `Falar com ${t.responsavel}` : '';
  const detalhe = falarCom || t.empresa || planoDe(t) || SITUACOES[t.situacao];
  const segundoBotao = { variant: 'outlined' as const, loading: salvando, sx: { minHeight: 44, px: 2.5, flex: { xs: 1, md: 'none' }, whiteSpace: 'nowrap' } };
  return (
    <Box sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <ButtonBase onClick={() => abrir({ tipo, id: t.cadastroId })} aria-label={`Abrir ficha de ${t.empresa ?? t.titulo}. ${contato ? '' : `${t.titulo}: `}${motivo}. ${detalhe}`}
        sx={{ width: '100%', gap: 1.5, textAlign: 'left', borderRadius: 2, '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.main' } }}>
        <Avatar sx={(tema) => ({ bgcolor: `color-mix(in srgb, ${tema.vars!.palette[cor].main} 14%, transparent)`, color: `${cor}.main` })}><Icone /></Avatar>
        <Box sx={{ flex: 1, minWidth: 0, '& .MuiTypography-root': { lineHeight: 1.35 } }}>
          <Typography noWrap sx={{ fontWeight: 600 }}>{t.titulo}</Typography>
          <Typography noWrap variant="body2" color={atrasado ? 'error' : contato ? 'textSecondary' : 'secondary'} sx={{ fontWeight: atrasado || !contato ? 600 : undefined }}>{motivo}</Typography>
          <Typography noWrap variant="body2" color="textSecondary">{detalhe}</Typography>
        </Box>
        <ChevronRightRounded color="action" />
      </ButtonBase>
      <Stack direction="row" sx={{ gap: 1, mt: 1, pl: { md: 6.5 } }}>
        <Ligar aparencia="botao" telefones={t.telefones} nome={t.empresa ?? t.titulo} detalhe={falarCom} />
        {contato && <Button {...segundoBotao} startIcon={<CheckRounded />} aria-label={`Falei hoje com ${t.titulo}`}
          onClick={() => registrar(() => mudarContato(tipo, t.cadastroId, t.titulo, t.ultimoContato, hoje))}>Falei hoje</Button>}
        {!contato && t.data === hoje && <Button {...segundoBotao} color="secondary" startIcon={<CakeRounded />} aria-label={`Dei parabéns para ${t.titulo}`}
          onClick={() => registrar(() => darParabens(tipo, t.cadastroId, t.titulo))}>Dei parabéns</Button>}
      </Stack>
    </Box>
  );
}

function Mes({ mes, mudarMes, dia, escolher }: { mes: dayjs.Dayjs; mudarMes: (m: dayjs.Dayjs) => void; dia: string; escolher: (d: string) => void }) {
  const de = mes.format(ISO);
  const ate = mes.endOf('month').format(ISO);
  const { data, error, refetch } = useQuery({ queryKey: ['agenda', de, ate], queryFn: () => api.agenda(de, ate), placeholderData: keepPreviousData });
  const porDia = Map.groupBy(data?.tarefas ?? [], (t) => t.data);
  const dias = Array.from({ length: mes.daysInMonth() }, (_, i) => mes.date(i + 1).format(ISO));
  return (
    <Card sx={{ p: 2.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6" component="h2" sx={{ '&::first-letter': { textTransform: 'uppercase' } }}>{mes.format('MMMM [de] YYYY')}</Typography>
        <Box>
          <IconButton aria-label="Mês anterior" onClick={() => mudarMes(mes.subtract(1, 'month'))}><ChevronLeftRounded /></IconButton>
          <IconButton aria-label="Próximo mês" onClick={() => mudarMes(mes.add(1, 'month'))}><ChevronRightRounded /></IconButton>
        </Box>
      </Stack>
      {error && <Falha erro={error} tentar={refetch} />}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.5 }}>
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((s) => (
          <Typography key={s} variant="caption" color="textSecondary" sx={{ textAlign: 'center', pb: 0.5 }}>{s}</Typography>
        ))}
        {dias.map((d, i) => {
          const tarefas = porDia.get(d) ?? [];
          const ehHoje = d === data?.hoje;
          return (
            <ButtonBase key={d} onClick={() => escolher(d)} aria-pressed={d === dia} aria-label={`${dataBr(d)}, ${tarefas.length} tarefa(s)`}
              sx={{
                gridColumnStart: i === 0 ? mes.day() + 1 : undefined, minHeight: { xs: 54, sm: 92 }, p: 0.5, borderRadius: '10px',
                display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: '3px',
                bgcolor: 'background.default', outline: d === dia ? '2px solid' : 'none', outlineColor: 'primary.main',
                '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.main' },
              }}>
              <Typography component="span" variant="body2" sx={{
                alignSelf: { xs: 'center', sm: 'flex-start' }, minWidth: 24, height: 24, lineHeight: '24px', borderRadius: 99, textAlign: 'center',
                ...(ehHoje && { bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700 }),
              }}>{i + 1}</Typography>
              {tarefas.slice(0, 2).map((t) => (
                <Box key={chaveDe(t)} component="span" title={t.titulo} sx={(tema) => ({
                  display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: '3px', px: 0.5, borderRadius: '5px', fontSize: 12, lineHeight: '18px', color: `${corDe(t)}.main`,
                  bgcolor: `color-mix(in srgb, ${tema.vars!.palette[corDe(t)].main} 14%, transparent)`,
                })}>
                  {t.tipo === 'ANIVERSARIO' && <CakeRounded sx={{ fontSize: 13 }} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.titulo}</span>
                </Box>
              ))}
              {tarefas.length > 2 && <Typography component="span" variant="caption" color="textSecondary" sx={{ display: { xs: 'none', sm: 'block' }, textAlign: 'left', px: 0.5 }}>+{tarefas.length - 2}</Typography>}
              {/* No celular cabem só bolinhas coloridas */}
              <Stack component="span" direction="row" sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', gap: '3px' }}>
                {tarefas.slice(0, 4).map((t, n) => <Box key={n} component="span" sx={{ width: 7, height: 7, borderRadius: 9, bgcolor: `${corDe(t)}.main` }} />)}
              </Stack>
            </ButtonBase>
          );
        })}
      </Box>
      <Stack direction="row" sx={{ gap: 2, mt: 2, flexWrap: 'wrap' }}>
        {([['info', 'Pessoas'], ['warning', 'Empresas'], ['secondary', 'Aniversários']] as const).map(([cor, texto]) => (
          <Stack key={cor} direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: 9, bgcolor: `${cor}.main` }} /><Typography variant="caption">{texto}</Typography>
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
