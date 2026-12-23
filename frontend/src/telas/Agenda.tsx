import BusinessRounded from '@mui/icons-material/BusinessRounded';
import CakeRounded from '@mui/icons-material/CakeRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Periodos, type Tarefa, type Tipo } from '../api';
import { planoDe, SITUACOES } from '../cadastros';
import { useAcoes } from '../componentes/acoes';
import { CampoData } from '../componentes/CampoData';
import { Falha } from '../componentes/Falha';
import { dataBr, telefone } from '../formatos';
import type { Aberto } from '../componentes/Ficha';

type Abrir = (a: Aberto) => void;
const ISO = 'YYYY-MM-DD';
const tipoDe = (t: Tarefa): Tipo => (t.origem === 'PESSOA' ? 'pessoas' : 'empresas');
const corDe = (t: Tarefa) => (t.tipo === 'ANIVERSARIO' ? 'secondary' : t.origem === 'PESSOA' ? 'info' : 'warning');

export function Agenda({ abrir }: { abrir: Abrir }) {
  const [hoje, setHoje] = useState(() => dayjs().format(ISO));
  const [outroDia, setOutroDia] = useState<string | null>(null); // null = hoje
  const [outroMes, setOutroMes] = useState<dayjs.Dayjs | null>(null); // null = mês atual
  const lista = useRef<HTMLDivElement>(null);
  const dia = outroDia ?? hoje;
  useEffect(() => { // tela deixada aberta de um dia para o outro
    const virarDia = () => setHoje(dayjs().format(ISO));
    window.addEventListener('focus', virarDia);
    document.addEventListener('visibilitychange', virarDia);
    return () => { window.removeEventListener('focus', virarDia); document.removeEventListener('visibilitychange', virarDia); };
  }, []);

  function escolher(d: string) {
    setOutroDia(d === hoje ? null : d);
    // No celular a lista do dia fica acima do calendário, fora da vista.
    if (window.matchMedia('(max-width: 899px)').matches) lista.current?.scrollIntoView({ behavior: 'smooth' });
  }
  return (
    <Stack spacing={3}>
      <CamposPeriodo />
      <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 7fr)' } }}>
        <Box ref={lista} sx={{ scrollMarginTop: 80 }}>
          <Dia dia={dia} abrir={abrir} voltar={() => { setOutroDia(null); setOutroMes(null); }} />
        </Box>
        <Mes mes={outroMes ?? dayjs(hoje).startOf('month')} mudarMes={setOutroMes} dia={dia} escolher={escolher} />
      </Box>
    </Stack>
  );
}

function CamposPeriodo() {
  const { executar } = useAcoes();
  const consultas = useQueryClient();
  const { data } = useQuery({ queryKey: ['periodos'], queryFn: api.periodos });
  async function salvar(novos: Periodos) {
    consultas.setQueryData(['periodos'], novos); // já aparece na tela, e mudar os dois campos em seguida não desfaz o primeiro
    if (!await executar(() => api.salvarPeriodos(novos))) consultas.setQueryData(['periodos'], data);
  }
  const campo = (id: keyof Periodos, rotulo: string) => (
    <TextField
      select size="small" label={rotulo} value={data?.[id] ?? ''} disabled={!data} sx={{ width: 190, bgcolor: 'background.paper', borderRadius: 3 }}
      onChange={(e) => void salvar({ ...data!, [id]: Number(e.target.value) })}
    >
      {Array.from({ length: 60 }, (_, i) => i + 1).filter((n) => n <= 12 || n % 6 === 0 || n === data?.[id]).map((n) => (
        <MenuItem key={n} value={n}>{n === 1 ? 'Todo mês' : `A cada ${n} meses`}</MenuItem>
      ))}
    </TextField>
  );
  return (
    <Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
      <Typography variant="h5" component="h1" sx={{ mr: 'auto' }}>Agenda</Typography>
      {campo('mesesPessoas', 'Falar com pessoas')}
      {campo('mesesEmpresas', 'Falar com empresas')}
    </Stack>
  );
}

function Dia({ dia, abrir, voltar }: { dia: string; abrir: Abrir; voltar: () => void }) {
  const { executar } = useAcoes();
  const [criando, setCriando] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: ['agenda', dia, dia], queryFn: () => api.agenda(dia, dia) });
  const ehHoje = dia === (data?.hoje ?? dayjs().format(ISO));
  const total = data?.tarefas.length ?? 0;
  return (
    <Card sx={{ p: 2.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, minHeight: 40 }}>
        <Typography variant="h6" component="h2">{ehHoje ? 'Para fazer hoje' : `Para fazer em ${dataBr(dia)}`}{total > 0 && ` (${total})`}</Typography>
        {!ehHoje && <Button size="small" onClick={voltar}>Voltar para hoje</Button>}
      </Stack>
      {error && <Falha erro={error} tentar={refetch} />}
      {!data && !error && [1, 2, 3].map((n) => <Skeleton key={n} height={110} />)}
      {data?.semCadastros && (
        <Stack spacing={1.5} sx={{ py: 3, alignItems: 'flex-start' }}>
          <Typography color="textSecondary">Cadastre sua primeira pessoa ou empresa para montar a agenda.</Typography>
          <Button variant="contained" onClick={() => abrir({ tipo: 'pessoas', id: null })}>Nova pessoa</Button>
          <Button variant="outlined" component={Link} to="/importar">Trazer meus clientes (foto ou planilha)</Button>
          <Button loading={criando} onClick={async () => { setCriando(true); await executar(api.criarExemplos); setCriando(false); }}>Ver com cadastros de exemplo</Button>
        </Stack>
      )}
      {data && !data.semCadastros && total === 0 && (
        <Typography color="textSecondary" sx={{ py: 3 }}>{ehHoje ? 'Tudo em dia. Nada pendente para hoje.' : 'Nada previsto para este dia.'}</Typography>
      )}
      {data?.tarefas.map((t) => <ItemTarefa key={`${t.tipo}-${t.origem}-${t.cadastroId}`} t={t} hoje={data.hoje} abrir={abrir} />)}
    </Card>
  );
}

function ItemTarefa({ t, hoje, abrir }: { t: Tarefa; hoje: string; abrir: Abrir }) {
  const { mudarContato, darParabens } = useAcoes();
  const tipo = tipoDe(t);
  const cor = corDe(t);
  const Icone = t.tipo === 'ANIVERSARIO' ? CakeRounded : t.origem === 'PESSOA' ? PersonRounded : BusinessRounded;
  const contato = t.tipo === 'CONTATO';
  const [salvando, setSalvando] = useState(false); // segura o botão até a lista atualizar
  async function registrar(acao: () => Promise<boolean>) {
    setSalvando(true);
    await acao();
    setSalvando(false);
  }
  return (
    <Stack direction="row" spacing={2} sx={{ py: 2, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <Avatar sx={(tema) => ({ bgcolor: `color-mix(in srgb, ${tema.vars!.palette[cor].main} 14%, transparent)`, color: `${cor}.main` })}><Icone /></Avatar>
      <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
        <Box>
          <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{t.titulo}</Typography>
          {planoDe(t) && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{planoDe(t)}</Typography>}
          <Typography variant="body2" color="textSecondary">
            {contato ? `${SITUACOES[t.situacao]}${t.dataPlano ? ` desde ${dataBr(t.dataPlano)}` : ''}` : `Aniversário${t.idade ? `, faz ${t.idade} ${t.idade === 1 ? 'ano' : 'anos'}` : ''}${t.empresa ? `, ${t.empresa}` : ''}`}
          </Typography>
          {t.atrasadoDesde && <Typography variant="body2" color="error" sx={{ fontWeight: 600 }}>Atrasado desde {dataBr(t.atrasadoDesde)}</Typography>}
        </Box>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          {t.telefones.map((f) => (
            <Chip key={f.rotulo} component="a" clickable size="small" variant="outlined" icon={<PhoneRounded />}
              href={`tel:+55${f.numero}`} label={`${f.rotulo}: ${telefone(f.numero)}`} />
          ))}
        </Stack>
        {contato && (
          <Box sx={{ pt: 1 }}>
            <CampoData valor={t.ultimoContato} rotulo="Último contato" descricao={`último contato com ${t.titulo}`}
              aoMudar={(d) => mudarContato(tipo, t.cadastroId, t.titulo, t.ultimoContato, d)} />
          </Box>
        )}
        <Stack direction="row" spacing={1}>
          {contato && <Button variant="contained" size="small" startIcon={<CheckRounded />} loading={salvando} aria-label={`Falei hoje com ${t.titulo}`}
            onClick={() => registrar(() => mudarContato(tipo, t.cadastroId, t.titulo, t.ultimoContato, hoje))}>Falei hoje</Button>}
          {!contato && t.data === hoje && <Button variant="contained" color="secondary" size="small" startIcon={<CakeRounded />} loading={salvando} aria-label={`Dei parabéns para ${t.titulo}`}
            onClick={() => registrar(() => darParabens(tipo, t.cadastroId, t.titulo))}>Dei parabéns</Button>}
          <Button size="small" aria-label={`Editar ${t.empresa ?? t.titulo}`} onClick={() => abrir({ tipo, id: t.cadastroId })}>Editar</Button>
        </Stack>
      </Stack>
    </Stack>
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
                <Box key={`${t.tipo}-${t.origem}-${t.cadastroId}`} component="span" title={t.titulo} sx={(tema) => ({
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
