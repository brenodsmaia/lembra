import AddRounded from '@mui/icons-material/AddRounded';
import ChecklistRounded from '@mui/icons-material/ChecklistRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { api, type Cadastro, type Filtro, type Tipo } from '../api';
import { CADASTROS, cnpjDe, nomeDe, planoDe, SITUACOES, telefonesDe } from '../cadastros';
import { ExcluirVarios } from '../componentes/ExcluirVarios';
import { Falha } from '../componentes/Falha';
import type { Aberto } from '../componentes/Ficha';
import { Ligar } from '../componentes/Ligar';
import { useTelaLarga } from '../componentes/telaLarga';
import { atraso, dataBr, telefone } from '../formatos';

const FILTROS: [Filtro, string][] = [['TODOS', 'Todos'], ['ATRASADOS', 'Atrasados'], ['CLIENTES', 'Clientes'], ['POTENCIAIS', 'Potenciais']];

/** O que a tabela (computador) e a lista (celular) recebem. */
type PropsItens = {
  tipo: Tipo; itens: Cadastro[]; abrir: (c: Cadastro) => void; excluir: (c: Cadastro) => void;
  selecionando: boolean; marcados: number[]; marcar: (ids: number[]) => void;
};

/** Mesma tela para pessoas e empresas; o que muda vem de cadastros.ts. */
export function Lista({ tipo, abrir }: { tipo: Tipo; abrir: (a: Aberto) => void }) {
  const config = CADASTROS[tipo];
  const larga = useTelaLarga();
  const [texto, setTexto] = useState('');
  const campoBusca = useRef<HTMLInputElement>(null);
  const limpar = () => { setTexto(''); campoBusca.current?.focus(); };
  const [{ busca, filtro, pagina }, setConsulta] = useState({ busca: '', filtro: 'TODOS' as Filtro, pagina: 0 });
  useEffect(() => { // espera a pessoa parar de digitar
    const espera = setTimeout(() => setConsulta((c) => (c.busca === texto ? c : { ...c, busca: texto, pagina: 0 })), 300);
    return () => clearTimeout(espera);
  }, [texto]);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['lista', tipo, busca, filtro, pagina], queryFn: () => api.listar(tipo, busca, filtro, pagina), placeholderData: keepPreviousData,
  });
  // Se a última página ficou vazia (exclusão), volta para a primeira.
  useEffect(() => { if (data && !data.itens.length && data.total && pagina) setConsulta((c) => ({ ...c, pagina: 0 })); }, [data, pagina]);
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [excluindo, setExcluindo] = useState<Cadastro[]>([]);
  useEffect(() => setMarcados([]), [busca, filtro, pagina]); // nunca exclui algo que não está à vista
  const itens = data?.itens ?? [];
  const escolhidos = itens.filter((c) => marcados.includes(c.id));
  const total = data?.total ?? 0;
  const pararSelecao = () => { setSelecionando(false); setMarcados([]); };
  const Itens = larga ? Tabela : ListaCelular;

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h5" component="h1">{config.titulo}</Typography>
        <Button variant="contained" startIcon={<AddRounded />} onClick={() => abrir({ tipo, id: null })} sx={{ minHeight: 44, px: 2.5 }}>{config.novo}</Button>
      </Stack>
      <Card>
        <Stack direction={{ xs: 'column', md: 'row' }} sx={{ p: { xs: 1.5, md: 2 }, gap: 1.5 }}>
          <TextField
            inputRef={campoBusca} size="small" placeholder={larga ? config.busca : 'Buscar'} value={texto} onChange={(e) => setTexto(e.target.value)} sx={{ width: { xs: '100%', md: 420 } }}
            slotProps={{
              htmlInput: { 'aria-label': config.busca, enterKeyHint: 'search' },
              input: {
                sx: { minHeight: 44 }, startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment>,
                endAdornment: texto && <InputAdornment position="end"><IconButton edge="end" aria-label="Limpar busca" onClick={limpar}><CloseRounded /></IconButton></InputAdornment>,
              },
            }}
          />
          <Stack direction="row" role="group" aria-label="Filtrar" sx={{ gap: 0.75, overflowX: 'auto', scrollbarWidth: 'none', flexShrink: 0 }}>
            {FILTROS.map(([id, rotulo]) => (
              <Chip key={id} clickable label={rotulo} variant="outlined" aria-pressed={filtro === id} onClick={() => setConsulta({ busca, filtro: id, pagina: 0 })}
                sx={{ height: 44, borderRadius: 99, fontWeight: 500, fontSize: 14, borderColor: '#7b8794', '& .MuiChip-label': { px: { xs: 1.125, md: 1.75 } }, ...(filtro === id && { bgcolor: 'action.selected', borderColor: 'primary.main', color: 'primary.main' }) }} />
            ))}
          </Stack>
        </Stack>
        {!!itens.length && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: selecionando ? 0.5 : 2, pr: 1, minHeight: 48, bgcolor: selecionando ? 'action.selected' : undefined }}>
            {selecionando && <MarcarTodos itens={itens} marcados={marcados} marcar={setMarcados} />}
            <Typography variant="body2" role="status" color={selecionando ? undefined : 'textSecondary'} sx={{ fontWeight: selecionando ? 600 : undefined }}>
              {selecionando ? `${escolhidos.length} ${escolhidos.length === 1 ? 'marcado' : 'marcados'}` : `${total} ${total === 1 ? tipo.slice(0, -1) : tipo}`}
            </Typography>
            {selecionando && <Button color="error" startIcon={<DeleteOutlineRounded />} disabled={!escolhidos.length} onClick={() => setExcluindo(escolhidos)} sx={{ minHeight: 44 }}>Excluir</Button>}
            <Button startIcon={selecionando ? undefined : <ChecklistRounded />} onClick={() => (selecionando ? pararSelecao() : setSelecionando(true))} sx={{ ml: 'auto', minHeight: 44 }}>
              {selecionando ? 'Cancelar' : 'Selecionar'}
            </Button>
          </Stack>
        )}
        <LinearProgress aria-label="Carregando" sx={{ height: 2, visibility: isFetching ? 'visible' : 'hidden' }} />
        {error && <Falha erro={error} tentar={refetch} sx={{ m: 2 }} />}
        {data?.total === 0 && (
          <Vazio
            titulo={busca.trim() ? `Nada encontrado para "${busca.trim()}"` : filtro === 'TODOS' ? config.vazio : 'Nenhum cadastro neste filtro.'}
            dica={busca.trim() ? 'Confira a escrita ou tente só o primeiro nome, o telefone ou a operadora.' : ''}
          >
            {!!busca.trim() && <Button variant="contained" onClick={limpar} sx={{ minHeight: 44 }}>Limpar busca</Button>}
            {filtro !== 'TODOS' && <Button variant="outlined" onClick={() => setConsulta({ busca, filtro: 'TODOS', pagina: 0 })} sx={{ minHeight: 44 }}>Procurar em todos</Button>}
            <Button variant="outlined" onClick={() => abrir({ tipo, id: null })} sx={{ minHeight: 44 }}>Cadastrar {config.novo.toLowerCase()}</Button>
          </Vazio>
        )}
        {!!itens.length && <Itens tipo={tipo} itens={itens} selecionando={selecionando} marcados={marcados} marcar={setMarcados} abrir={(c) => abrir({ tipo, id: c.id })} excluir={(c) => setExcluindo([c])} />}
        {total > 20 && (
          <TablePagination component="div" count={total} page={pagina} rowsPerPage={20} rowsPerPageOptions={[20]}
            onPageChange={(_, p) => { setConsulta({ busca, filtro, pagina: p }); window.scrollTo({ top: 0 }); }} />
        )}
      </Card>
      {!!excluindo.length && <ExcluirVarios tipo={tipo} cadastros={excluindo} aoFechar={() => setExcluindo([])} aoExcluir={pararSelecao} />}
    </Stack>
  );
}

function Vazio({ titulo, dica, children }: { titulo: string; dica: string; children: React.ReactNode }) {
  return (
    <Stack spacing={1.5} role="status" sx={{ p: 3, alignItems: 'center', textAlign: 'center' }}>
      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{titulo}</Typography>
      {dica && <Typography color="textSecondary">{dica}</Typography>}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>{children}</Stack>
    </Stack>
  );
}

/** Atraso por extenso, para não depender só da cor. */
function ProximoContato({ c, prefixo = '' }: { c: Cadastro; prefixo?: string }) {
  const hoje = dayjs().format('YYYY-MM-DD');
  const atrasado = atraso(c.proximoContato, hoje);
  return (
    <Typography variant="body2" color={atrasado ? 'error' : prefixo && c.proximoContato !== hoje ? 'textSecondary' : undefined} sx={{ fontWeight: atrasado || c.proximoContato === hoje ? 600 : undefined }}>
      {atrasado || (c.proximoContato === hoje ? 'Falar hoje' : prefixo + dataBr(c.proximoContato))}
    </Typography>
  );
}

function MarcarTodos({ itens, marcados, marcar }: Pick<PropsItens, 'itens' | 'marcados' | 'marcar'>) {
  const todos = itens.every((c) => marcados.includes(c.id));
  return (
    <Checkbox checked={todos} indeterminate={!todos && marcados.length > 0} onChange={() => marcar(todos ? [] : itens.map((c) => c.id))}
      sx={{ width: 48, height: 48 }} slotProps={{ input: { 'aria-label': 'Marcar todos desta página' } }} />
  );
}

const alternar = (ids: number[], id: number) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
const semPlano = (c: Cadastro) => (c.situacao === 'CLIENTE' ? 'Plano não informado' : 'Sem plano');

/** Regra das tabelas: linhas de 64 px, no máximo duas linhas por célula, larguras fixas; clicar na linha abre a ficha. */
function Tabela({ tipo, itens, abrir, excluir, selecionando, marcados, marcar }: PropsItens) {
  return (
    <Table sx={{ tableLayout: 'fixed', '& td, & th': { px: 1.5, py: 0 }, '& th': { height: 44, color: 'text.secondary', bgcolor: 'background.default' }, '& td': { height: 64 } }}>
      <TableHead>
        <TableRow>
          {selecionando && (
            <TableCell sx={{ width: 58 }} aria-label="Marcar" />
          )}
          <TableCell sx={{ width: '27%' }}>Nome</TableCell><TableCell sx={{ width: '18%' }}>Telefone</TableCell><TableCell sx={{ width: '23%' }}>Plano</TableCell>
          <TableCell sx={{ width: '13%' }}>Último contato</TableCell><TableCell sx={{ width: '19%' }}>Próximo contato</TableCell>
          {!selecionando && <TableCell sx={{ width: 64 }} aria-label="Ações" />}
        </TableRow>
      </TableHead>
      <TableBody>
        {itens.map((c) => {
          const nome = nomeDe(tipo, c);
          const detalhe = tipo === 'empresas' ? [cnpjDe(c), c.responsavel].filter(Boolean).join(', ') : c.nascimento && `Nascimento ${c.nascimento}`;
          return (
            <TableRow key={c.id} hover selected={marcados.includes(c.id)} onClick={() => (selecionando ? marcar(alternar(marcados, c.id)) : abrir(c))} sx={{ cursor: 'pointer' }}>
              {selecionando && (
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={marcados.includes(c.id)} onChange={() => marcar(alternar(marcados, c.id))} slotProps={{ input: { 'aria-label': `Marcar ${nome}` } }} />
                </TableCell>
              )}
              <TableCell>
                {selecionando ? <Typography noWrap title={nome} sx={{ fontWeight: 600 }}>{nome}</Typography> : (
                  <Link component="button" color="inherit" underline="hover" noWrap title={nome} onClick={(e) => { e.stopPropagation(); abrir(c); }}
                    sx={{ display: 'block', maxWidth: '100%', fontSize: 16, fontWeight: 600, textAlign: 'left' }}>{nome}</Link>
                )}
                {detalhe && <Typography variant="body2" color="textSecondary" noWrap title={String(detalhe)}>{detalhe}</Typography>}
              </TableCell>
              <TableCell>
                {selecionando ? telefone(telefonesDe(tipo, c)[0]?.numero ?? '') || 'Sem telefone' : <Ligar aparencia="tabela" telefones={telefonesDe(tipo, c)} nome={nome} />}
              </TableCell>
              <TableCell>
                <Typography variant="body2" noWrap title={planoDe(c)} color={planoDe(c) ? undefined : 'textSecondary'}>{planoDe(c) || semPlano(c)}</Typography>
                <Typography variant="body2" color="textSecondary" noWrap>{SITUACOES[c.situacao]}</Typography>
              </TableCell>
              <TableCell>{dataBr(c.ultimoContato)}</TableCell>
              <TableCell><ProximoContato c={c} /></TableCell>
              {!selecionando && (
                <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                  <IconButton aria-label={`Excluir ${nome}`} title="Excluir" onClick={() => excluir(c)}><DeleteOutlineRounded /></IconButton>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** No celular: nome, plano, próximo contato e ligar. O resto fica na ficha. */
function ListaCelular({ tipo, itens, abrir, selecionando, marcados, marcar }: PropsItens) {
  return (
    <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
      {itens.map((c) => {
        const nome = nomeDe(tipo, c);
        const marcado = marcados.includes(c.id);
        return (
          <Stack component="li" direction="row" key={c.id} sx={{ alignItems: 'center', pr: 1, borderTop: 1, borderColor: 'divider', bgcolor: marcado ? 'action.selected' : undefined }}>
            {selecionando && <Checkbox checked={marcado} onChange={() => marcar(alternar(marcados, c.id))} sx={{ ml: 0.5, width: 48, height: 48 }} slotProps={{ input: { 'aria-label': `Marcar ${nome}` } }} />}
            <ButtonBase onClick={() => (selecionando ? marcar(alternar(marcados, c.id)) : abrir(c))}
              sx={{ flex: 1, minWidth: 0, minHeight: 80, pl: selecionando ? 0.5 : 2, py: 1, textAlign: 'left', justifyContent: 'flex-start', '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.main' } }}>
              <Box sx={{ minWidth: 0, width: '100%', '& .MuiTypography-root': { lineHeight: 1.35 } }}>
                <Typography noWrap sx={{ fontWeight: 600 }}>{nome}</Typography>
                <Typography noWrap variant="body2" color="textSecondary">{cnpjDe(c) && `${cnpjDe(c)}, `}{planoDe(c) || (c.cnpj ? semPlano(c).toLowerCase() : c.situacao === 'CLIENTE' ? 'Plano não informado' : 'Cliente em potencial, sem plano')}</Typography>
                <ProximoContato c={c} prefixo="Próximo contato em " />
              </Box>
            </ButtonBase>
            {!selecionando && <Ligar aparencia="icone" telefones={telefonesDe(tipo, c)} nome={nome} />}
          </Stack>
        );
      })}
    </Box>
  );
}
