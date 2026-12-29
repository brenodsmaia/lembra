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
import { api, type Contact, type ContactFilter, type Kind } from '../api';
import { CONTACT_KINDS, cnpjOf, nameOf, planOf, STATUS_LABELS, phonesOf } from '../contacts';
import { DeleteDialog } from '../components/DeleteDialog';
import { LoadError } from '../components/LoadError';
import type { OpenedContact } from '../components/ContactSheet';
import { CallButton } from '../components/CallButton';
import { useLayer } from '../components/layer';
import { useWideScreen } from '../components/wideScreen';
import { overdueText, formatDate, formatPhone } from '../formats';

const FILTERS: [ContactFilter, string][] = [['ALL', 'Todos'], ['OVERDUE', 'Atrasados'], ['CLIENTS', 'Clientes'], ['LEADS', 'Potenciais']];

/** What the table (computer) and the list (phone) receive. */
type ItemsProps = {
  kind: Kind; items: Contact[]; openContact: (c: Contact) => void; remove: (c: Contact) => void;
  selecting: boolean; selectedIds: number[]; setSelected: (ids: number[]) => void;
};

/** Same screen for people and companies; what differs comes from contacts.ts. */
export function ContactListScreen({ kind, openContact }: { kind: Kind; openContact: (a: OpenedContact) => void }) {
  const config = CONTACT_KINDS[kind];
  const wide = useWideScreen();
  const [text, setText] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const clear = () => { setText(''); searchInput.current?.focus(); };
  const [{ search, filter, page }, setQuery] = useState({ search: '', filter: 'ALL' as ContactFilter, page: 0 });
  useEffect(() => { // waits for the user to stop typing
    const timer = setTimeout(() => setQuery((c) => (c.search === text ? c : { ...c, search: text, page: 0 })), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['list', kind, search, filter, page], queryFn: () => api.list(kind, search, filter, page), placeholderData: keepPreviousData,
  });
  // If the last page became empty (deletion), go back to the first.
  useEffect(() => { if (data && !data.items.length && data.total && page) setQuery((c) => ({ ...c, page: 0 })); }, [data, page]);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const deleting = useLayer<Contact[]>();
  useEffect(() => setSelectedIds([]), [search, filter, page]); // never deletes something that is out of sight
  const items = data?.items ?? [];
  const chosen = items.filter((c) => selectedIds.includes(c.id));
  const total = data?.total ?? 0;
  const stopSelecting = () => { setSelecting(false); setSelectedIds([]); };
  const Items = wide ? ContactTable : MobileList;

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h5" component="h1">{config.title}</Typography>
        <Button variant="contained" startIcon={<AddRounded />} onClick={() => openContact({ kind, id: null })} sx={{ minHeight: 44, px: 2.5 }}>{config.newLabel}</Button>
      </Stack>
      <Card>
        <Stack direction={{ xs: 'column', md: 'row' }} sx={{ p: { xs: 1.5, md: 2 }, gap: 1.5 }}>
          <TextField
            inputRef={searchInput} size="small" placeholder={wide ? config.search : 'Buscar'} value={text} onChange={(e) => setText(e.target.value)} sx={{ width: { xs: '100%', md: 420 } }}
            slotProps={{
              htmlInput: { 'aria-label': config.search, enterKeyHint: 'search' },
              input: {
                sx: { minHeight: 44 }, startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment>,
                endAdornment: text && <InputAdornment position="end"><IconButton edge="end" aria-label="Limpar busca" onClick={clear}><CloseRounded /></IconButton></InputAdornment>,
              },
            }}
          />
          <Stack direction="row" role="group" aria-label="Filtrar" sx={{ gap: 0.75, overflowX: 'auto', scrollbarWidth: 'none', flexShrink: 0 }}>
            {FILTERS.map(([id, label]) => (
              <Chip key={id} clickable label={label} variant="outlined" aria-pressed={filter === id} onClick={() => setQuery({ search, filter: id, page: 0 })}
                sx={{ height: 44, borderRadius: 99, fontWeight: 500, fontSize: 14, borderColor: '#7b8794', '& .MuiChip-label': { px: { xs: 1.125, md: 1.75 } }, ...(filter === id && { bgcolor: 'action.selected', borderColor: 'primary.main', color: 'primary.main' }) }} />
            ))}
          </Stack>
        </Stack>
        {!!items.length && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: selecting ? 0.5 : 2, pr: 1, minHeight: 48, bgcolor: selecting ? 'action.selected' : undefined }}>
            {selecting && <SelectAll items={items} selectedIds={selectedIds} setSelected={setSelectedIds} />}
            <Typography variant="body2" role="status" color={selecting ? undefined : 'textSecondary'} sx={{ fontWeight: selecting ? 600 : undefined }}>
              {selecting ? `${chosen.length} ${chosen.length === 1 ? 'marcado' : 'marcados'}` : `${total} ${total === 1 ? config.singular : config.plural}`}
            </Typography>
            {selecting && <Button color="error" startIcon={<DeleteOutlineRounded />} disabled={!chosen.length} onClick={() => deleting.show(chosen)} sx={{ minHeight: 44 }}>Excluir</Button>}
            <Button startIcon={selecting ? undefined : <ChecklistRounded />} onClick={() => (selecting ? stopSelecting() : setSelecting(true))} sx={{ ml: 'auto', minHeight: 44 }}>
              {selecting ? 'Cancelar' : 'Selecionar'}
            </Button>
          </Stack>
        )}
        <LinearProgress aria-label="Carregando" sx={{ height: 2, visibility: isFetching ? 'visible' : 'hidden' }} />
        {error && <LoadError error={error} retry={refetch} sx={{ m: 2 }} />}
        {data?.total === 0 && (
          <EmptyState
            title={search.trim() ? `Nada encontrado para "${search.trim()}"` : filter === 'ALL' ? config.emptyText : 'Nenhum cadastro neste filtro.'}
            hint={search.trim() ? 'Confira a escrita ou tente só o primeiro nome, o telefone ou a operadora.' : ''}
          >
            {!!search.trim() && <Button variant="contained" onClick={clear} sx={{ minHeight: 44 }}>Limpar busca</Button>}
            {filter !== 'ALL' && <Button variant="outlined" onClick={() => setQuery({ search, filter: 'ALL', page: 0 })} sx={{ minHeight: 44 }}>Procurar em todos</Button>}
            <Button variant="outlined" onClick={() => openContact({ kind, id: null })} sx={{ minHeight: 44 }}>Cadastrar {config.newLabel.toLowerCase()}</Button>
          </EmptyState>
        )}
        {!!items.length && <Items kind={kind} items={items} selecting={selecting} selectedIds={selectedIds} setSelected={setSelectedIds} openContact={(c) => openContact({ kind, id: c.id })} remove={(c) => deleting.show([c])} />}
        {total > 20 && (
          <TablePagination component="div" count={total} page={page} rowsPerPage={20} rowsPerPageOptions={[20]}
            onPageChange={(_, p) => { setQuery({ search, filter, page: p }); window.scrollTo({ top: 0 }); }} />
        )}
      </Card>
      {deleting.data && <DeleteDialog kind={kind} contacts={deleting.data} onClose={deleting.hide} onDeleted={() => { deleting.hide(); stopSelecting(); }} />}
    </Stack>
  );
}

function EmptyState({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <Stack spacing={1.5} role="status" sx={{ p: 3, alignItems: 'center', textAlign: 'center' }}>
      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{title}</Typography>
      {hint && <Typography color="textSecondary">{hint}</Typography>}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>{children}</Stack>
    </Stack>
  );
}

/** Overdue in words, so it does not depend on color alone. */
function NextContact({ c, prefix = '' }: { c: Contact; prefix?: string }) {
  const today = dayjs().format('YYYY-MM-DD');
  const overdue = overdueText(c.nextContact, today, c.returnDate);
  return (
    <Typography variant="body2" color={overdue ? 'error' : prefix && c.nextContact !== today ? 'textSecondary' : undefined} sx={{ fontWeight: overdue || c.nextContact === today ? 600 : undefined }}>
      {overdue || (c.nextContact === today ? 'Falar hoje' : prefix + formatDate(c.nextContact))}
    </Typography>
  );
}

function SelectAll({ items, selectedIds, setSelected }: Pick<ItemsProps, 'items' | 'selectedIds' | 'setSelected'>) {
  const all = items.every((c) => selectedIds.includes(c.id));
  return (
    <Checkbox checked={all} indeterminate={!all && selectedIds.length > 0} onChange={() => setSelected(all ? [] : items.map((c) => c.id))}
      sx={{ width: 48, height: 48 }} slotProps={{ input: { 'aria-label': 'Marcar todos desta página' } }} />
  );
}

const toggle = (ids: number[], id: number) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
const noPlanText = (c: Contact) => (c.status === 'CLIENT' ? 'Plano não informado' : 'Sem plano');

/** Table rules: 64 px rows, at most two lines per cell, fixed widths; clicking a row opens the contact. */
function ContactTable({ kind, items, openContact, remove, selecting, selectedIds, setSelected }: ItemsProps) {
  return (
    <Table sx={{ tableLayout: 'fixed', '& td, & th': { px: 1.5, py: 0 }, '& th': { height: 44, color: 'text.secondary', bgcolor: 'background.default' }, '& td': { height: 64 } }}>
      <TableHead>
        <TableRow>
          {selecting && (
            <TableCell sx={{ width: 58 }} aria-label="Marcar" />
          )}
          <TableCell sx={{ width: '27%' }}>Nome</TableCell><TableCell sx={{ width: '18%' }}>Telefone</TableCell><TableCell sx={{ width: '23%' }}>Plano</TableCell>
          <TableCell sx={{ width: '13%' }}>Último contato</TableCell><TableCell sx={{ width: '19%' }}>Próximo contato</TableCell>
          {!selecting && <TableCell sx={{ width: 64 }} aria-label="Ações" />}
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((c) => {
          const name = nameOf(kind, c);
          const detail = kind === 'companies' ? [cnpjOf(c), c.contactPerson].filter(Boolean).join(', ') : c.birthDate && `Nascimento ${c.birthDate}`;
          return (
            <TableRow key={c.id} hover selected={selectedIds.includes(c.id)} onClick={() => (selecting ? setSelected(toggle(selectedIds, c.id)) : openContact(c))} sx={{ cursor: 'pointer' }}>
              {selecting && (
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={selectedIds.includes(c.id)} onChange={() => setSelected(toggle(selectedIds, c.id))} slotProps={{ input: { 'aria-label': `Marcar ${name}` } }} />
                </TableCell>
              )}
              <TableCell>
                {selecting ? <Typography noWrap title={name} sx={{ fontWeight: 600 }}>{name}</Typography> : (
                  <Link component="button" color="inherit" underline="hover" noWrap title={name} onClick={(e) => { e.stopPropagation(); openContact(c); }}
                    sx={{ display: 'block', maxWidth: '100%', fontSize: 16, fontWeight: 600, textAlign: 'left' }}>{name}</Link>
                )}
                {detail && <Typography variant="body2" color="textSecondary" noWrap title={String(detail)}>{detail}</Typography>}
              </TableCell>
              <TableCell>
                {selecting ? formatPhone(phonesOf(kind, c)[0]?.number ?? '') || 'Sem telefone' : <CallButton appearance="table" phones={phonesOf(kind, c)} name={name} />}
              </TableCell>
              <TableCell>
                <Typography variant="body2" noWrap title={planOf(c)} color={planOf(c) ? undefined : 'textSecondary'}>{planOf(c) || noPlanText(c)}</Typography>
                <Typography variant="body2" color="textSecondary" noWrap>{STATUS_LABELS[c.status]}</Typography>
              </TableCell>
              <TableCell>{formatDate(c.lastContact)}</TableCell>
              <TableCell><NextContact c={c} /></TableCell>
              {!selecting && (
                <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                  <IconButton aria-label={`Excluir ${name}`} title="Excluir" onClick={() => remove(c)}><DeleteOutlineRounded /></IconButton>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** On phones: name, plan, next contact and call. The rest is in the contact sheet. */
function MobileList({ kind, items, openContact, selecting, selectedIds, setSelected }: ItemsProps) {
  return (
    <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
      {items.map((c) => {
        const name = nameOf(kind, c);
        const isSelected = selectedIds.includes(c.id);
        return (
          <Stack component="li" direction="row" key={c.id} sx={{ alignItems: 'center', pr: 1, borderTop: 1, borderColor: 'divider', bgcolor: isSelected ? 'action.selected' : undefined }}>
            {selecting && <Checkbox checked={isSelected} onChange={() => setSelected(toggle(selectedIds, c.id))} sx={{ ml: 0.5, width: 48, height: 48 }} slotProps={{ input: { 'aria-label': `Marcar ${name}` } }} />}
            <ButtonBase onClick={() => (selecting ? setSelected(toggle(selectedIds, c.id)) : openContact(c))}
              sx={{ flex: 1, minWidth: 0, minHeight: 80, pl: selecting ? 0.5 : 2, py: 1, textAlign: 'left', justifyContent: 'flex-start', '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.main' } }}>
              <Box sx={{ minWidth: 0, width: '100%', '& .MuiTypography-root': { lineHeight: 1.35 } }}>
                <Typography noWrap sx={{ fontWeight: 600 }}>{name}</Typography>
                <Typography noWrap variant="body2" color="textSecondary">{cnpjOf(c) && `${cnpjOf(c)}, `}{planOf(c) || (c.cnpj ? noPlanText(c).toLowerCase() : c.status === 'CLIENT' ? 'Plano não informado' : 'Cliente em potencial, sem plano')}</Typography>
                <NextContact c={c} prefix="Próximo contato em " />
              </Box>
            </ButtonBase>
            {!selecting && <CallButton appearance="icon" phones={phonesOf(kind, c)} name={name} />}
          </Stack>
        );
      })}
    </Box>
  );
}
