import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { api, type Cadastro, type Tipo } from '../api';
import { CADASTROS, nomeDe, planoDe, SITUACOES } from '../cadastros';
import { useAcoes } from '../componentes/acoes';
import { CampoData } from '../componentes/CampoData';
import { Falha } from '../componentes/Falha';
import { ExcluirVarios } from '../componentes/ExcluirVarios';
import type { Aberto } from '../componentes/Ficha';
import { cnpj, dataBr, telefone } from '../formatos';

/** Mesma tela para pessoas e empresas; o que muda vem de cadastros.ts. */
export function Lista({ tipo, abrir }: { tipo: Tipo; abrir: (a: Aberto) => void }) {
  const config = CADASTROS[tipo];
  const { mudarContato } = useAcoes();
  const larga = useMediaQuery(useTheme().breakpoints.up('md'), { noSsr: true }); // no celular, tudo vai para a primeira coluna
  const [texto, setTexto] = useState('');
  const [{ busca, pagina }, setFiltro] = useState({ busca: '', pagina: 0 });
  useEffect(() => { // espera a pessoa parar de digitar
    const espera = setTimeout(() => setFiltro((f) => (f.busca === texto ? f : { busca: texto, pagina: 0 })), 300);
    return () => clearTimeout(espera);
  }, [texto]);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['lista', tipo, busca, pagina], queryFn: () => api.listar(tipo, busca, pagina), placeholderData: keepPreviousData,
  });
  // Se a última página ficou vazia (exclusão), volta para a primeira.
  useEffect(() => { if (data && !data.itens.length && data.total && pagina) setFiltro({ busca, pagina: 0 }); }, [data, busca, pagina]);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [excluindo, setExcluindo] = useState<Cadastro[]>([]);
  useEffect(() => setMarcados([]), [busca, pagina]); // nunca exclui algo que não está à vista
  const itens = data?.itens ?? [];
  const escolhidos = itens.filter((c) => marcados.includes(c.id));
  const hoje = dayjs().format('YYYY-MM-DD');

  const telefones = (c: Cadastro) => config.campos.filter((f) => f.telefone && c[f.id]).map((f) => (
    <Typography key={f.id} variant="body2" noWrap sx={{ py: larga ? 0 : 0.5 }}>
      {f.rotulo.replace('Telefone do ', '').replace(/^./, (l) => l.toUpperCase())}: <Link href={`tel:+55${c[f.id]}`}>{telefone(String(c[f.id]))}</Link>
    </Typography>
  ));
  const plano = (c: Cadastro) => (
    <>
      <Typography variant="body2" color={planoDe(c) ? undefined : 'textSecondary'} sx={{ fontWeight: planoDe(c) ? 500 : undefined }}>{planoDe(c) || 'Plano não informado'}</Typography>
      <Typography variant="body2" color="textSecondary">{SITUACOES[c.situacao]}</Typography>
    </>
  );
  const ultimoContato = (c: Cadastro) => (
    <CampoData valor={c.ultimoContato} rotulo={larga ? '' : 'Último contato'} descricao={`último contato com ${nomeDe(tipo, c)}`}
      aoMudar={(d) => mudarContato(tipo, c.id, nomeDe(tipo, c), c.ultimoContato, d)} />
  );
  const corProximo = (c: Cadastro) => (c.proximoContato < hoje ? { color: 'error.main', fontWeight: 600 } : undefined);

  return (
    <Stack spacing={3}>
      <Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="h5" component="h1" sx={{ mr: 'auto' }}>{config.titulo}</Typography>
        <Button variant="contained" startIcon={<AddRounded />} onClick={() => abrir({ tipo, id: null })}>{config.novo}</Button>
      </Stack>
      <Card>
        <TextField
          type="search" size="small" placeholder={config.busca} value={texto} onChange={(e) => setTexto(e.target.value)}
          sx={{ m: 2, width: 'min(420px, calc(100% - 32px))' }}
          slotProps={{ htmlInput: { 'aria-label': config.busca }, input: { startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment> } }}
        />
        {!!itens.length && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 0.5, minHeight: 48, bgcolor: escolhidos.length ? 'action.selected' : undefined }}>
            <Checkbox
              checked={escolhidos.length === itens.length} indeterminate={!!escolhidos.length && escolhidos.length < itens.length}
              onChange={(e) => setMarcados(e.target.checked ? itens.map((c) => c.id) : [])} slotProps={{ input: { 'aria-label': 'Marcar todos desta página' } }}
            />
            <Typography variant="body2" color="textSecondary" role="status">
              {escolhidos.length ? `${escolhidos.length} ${escolhidos.length === 1 ? 'marcado' : 'marcados'}` : 'Marcar todos desta página'}
            </Typography>
            {!!escolhidos.length && <Button color="error" startIcon={<DeleteOutlineRounded />} onClick={() => setExcluindo(escolhidos)}>Excluir</Button>}
          </Stack>
        )}
        <LinearProgress aria-label="Carregando" sx={{ visibility: isFetching ? 'visible' : 'hidden' }} />
        {error && <Falha erro={error} tentar={refetch} sx={{ m: 2 }} />}
        {data?.total === 0 && <Typography color="textSecondary" sx={{ p: 3 }}>{busca ? 'Nada encontrado para esta busca.' : config.vazio}</Typography>}
        {!!data?.total && (
          <TableContainer>
            <Table>
              {larga && (
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox" /><TableCell>Nome</TableCell><TableCell>Telefones</TableCell><TableCell>Plano</TableCell>
                    <TableCell>Último contato</TableCell><TableCell>Próximo contato</TableCell><TableCell />
                  </TableRow>
                </TableHead>
              )}
              <TableBody>
                {data.itens.map((c) => (
                  <TableRow key={c.id} hover selected={marcados.includes(c.id)}>
                    <TableCell padding="checkbox" sx={{ verticalAlign: larga ? undefined : 'top', pt: larga ? undefined : 0.75 }}>
                      <Checkbox checked={marcados.includes(c.id)} slotProps={{ input: { 'aria-label': `Marcar ${nomeDe(tipo, c)}` } }}
                        onChange={(e) => setMarcados(e.target.checked ? [...marcados, c.id] : marcados.filter((id) => id !== c.id))} />
                    </TableCell>
                    <TableCell sx={{ overflowWrap: 'anywhere' }}>
                      <Link component="button" color="inherit" underline="hover" onClick={() => abrir({ tipo, id: c.id })} sx={{ fontSize: 16, fontWeight: 600, textAlign: 'left' }}>{nomeDe(tipo, c)}</Link>
                      {c.cnpj && <Typography variant="body2" color="textSecondary">{cnpj(String(c.cnpj))}</Typography>}
                      {(c.responsavel || c.nascimento) && (
                        <Typography variant="body2" color="textSecondary">
                          {[c.responsavel, c.nascimento && `nascimento ${c.nascimento}`].filter(Boolean).join(', ')}
                        </Typography>
                      )}
                      {!larga && (
                        <>
                          {plano(c)}
                          {telefones(c)}
                          <Typography variant="body2" sx={{ mb: 1.5, ...corProximo(c) }}>Próximo contato: {dataBr(c.proximoContato)}</Typography>
                          {ultimoContato(c)}
                        </>
                      )}
                    </TableCell>
                    {larga && (
                      <>
                        <TableCell>{telefones(c)}</TableCell>
                        <TableCell sx={{ overflowWrap: 'anywhere' }}>{plano(c)}</TableCell>
                        <TableCell>{ultimoContato(c)}</TableCell>
                        <TableCell sx={corProximo(c)}>{dataBr(c.proximoContato)}</TableCell>
                      </>
                    )}
                    <TableCell align="right" sx={{ verticalAlign: larga ? undefined : 'top', whiteSpace: larga ? 'nowrap' : undefined, px: larga ? undefined : 1 }}>
                      <Button size="small" aria-label={`Editar ${nomeDe(tipo, c)}`} onClick={() => abrir({ tipo, id: c.id })}>Editar</Button>
                      <IconButton aria-label={`Excluir ${nomeDe(tipo, c)}`} title="Excluir" onClick={() => setExcluindo([c])}><DeleteOutlineRounded /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {!!data && data.total > 20 && (
          <TablePagination component="div" count={data.total} page={pagina} rowsPerPage={20} rowsPerPageOptions={[20]}
            onPageChange={(_, p) => setFiltro({ busca, pagina: p })} />
        )}
      </Card>
      {!!excluindo.length && <ExcluirVarios tipo={tipo} cadastros={excluindo} aoFechar={() => setExcluindo([])} />}
    </Stack>
  );
}
