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
import { useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { api, ApiError, type RowReview, type ImportRow } from '../api';
import { planOf } from '../contacts';
import { AliveContext, useActions } from '../components/actions';
import { useToast } from '../components/Toasts';
import { ImportRowFields, emptyRow } from '../components/ImportRowFields';
import { useFocusError } from '../components/focusError';
import { formatCnpj, formatPhone } from '../formats';

export type Item = { id: number; row: ImportRow; uncertainty: string; included: boolean; review?: RowReview };
type Props = { items: Item[]; setItems: Dispatch<SetStateAction<Item[]>>; visible: boolean };

const PAGE_SIZE = 25;
const MAX_ROWS = 2000; // same limit as the server
let nextId = 1;
const createItem = (row: ImportRow, uncertainty = ''): Item => ({ id: nextId++, row: tidy(row), uncertainty, included: true });

/** Formats only what is complete. An incomplete number shows as it was read, to compare with the paper. */
function tidy(l: ImportRow): ImportRow {
  const phone = (t: string) => (/^\d{10,11}$/.test(t.replace(/\D/g, '')) ? formatPhone(t) : t);
  return {
    ...l, phone: phone(l.phone), phone2: phone(l.phone2), decisionMakerPhone: phone(l.decisionMakerPhone), hrPhone: phone(l.hrPhone),
    contactPhone: phone(l.contactPhone), cnpj: l.cnpj.replace(/[^A-Za-z0-9]/g, '').length === 14 ? formatCnpj(l.cnpj) : l.cnpj,
  };
}
const hasError = (i: Item) => Object.keys(i.review?.errors ?? {}).length > 0;
function message(e: unknown) {
  if (e instanceof ApiError && e.fields.rows) return e.fields.rows; // e.g. more than 2000 contacts
  return e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.';
}

/** Shrinks the photo before sending: faster on phones, and removes the location embedded in the image. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new Error(`Não consegui abrir ${file.name}. Envie em JPG ou PNG.`); });
  const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, reject) => canvas.toBlob((b) => (b ? ok(b) : reject(new Error('Não consegui preparar a foto.'))), 'image/jpeg', 0.88));
}

export function ImportScreen({ items, setItems, visible }: Props) {
  const showToast = useToast();
  const { reload } = useActions();
  const alive = useContext(AliveContext);
  const { data: options } = useQuery({ queryKey: ['importOptions'], queryFn: api.importOptions });
  const [reading, setReading] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);
  const chosen = items.filter((i) => i.included);
  const withErrors = chosen.filter(hasError).length;

  // Reviews on the server whenever the data changes or the screen shows up again. An old answer never overwrites a newer one.
  const rowsKey = JSON.stringify(items.map((i) => i.row));
  const [reviewedKey, setReviewedKey] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [attempt, setAttempt] = useState(0); // changes to review the same data again
  const reviewAgain = () => setAttempt((n) => n + 1);
  useEffect(() => {
    setReviewedKey('');
    setReviewError('');
    if (!items.length || !visible) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { reviews } = await api.reviewRows(items.map((i) => i.row));
        if (cancelled) return;
        const byId = new Map(items.map((i, n) => [i.id, reviews[n]]));
        setItems((current) => current.map((i) => {
          const review = byId.get(i.id);
          if (!review) return i;
          // Duplicates start unchecked, and get checked again if they stop being duplicates.
          const duplicate = !!review.duplicate;
          return { ...i, review, included: duplicate === !!i.review?.duplicate ? i.included : !duplicate };
        }));
        setReviewedKey(rowsKey);
      } catch (e) {
        if (!cancelled) setReviewError(message(e));
      }
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsKey, visible, attempt]);

  useEffect(() => { // avoids closing the tab and losing what was not saved
    if (!items.length) return;
    const hold = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', hold);
    return () => window.removeEventListener('beforeunload', hold);
  }, [items.length]);

  async function readPhotos(photos: File[]) {
    setError('');
    const failures: string[] = [];
    for (const [n, photo] of photos.entries()) {
      if (!alive()) break; // another account took the tab: these photos must not go with its session
      setReading(`Lendo foto ${n + 1} de ${photos.length}. Pode levar até um minuto.`);
      try {
        const image = await shrink(photo);
        if (!alive()) break;
        const readRows = await api.readPhoto(image);
        if (!readRows.length) failures.push(`${photo.name}: nenhum cliente encontrado.`);
        setItems((current) => [...current, ...readRows.map((l) => createItem(l.row, l.uncertainty))]);
      } catch (e) {
        failures.push(`${photo.name}: ${message(e)}`);
      }
    }
    setReading('');
    setError(failures.join(' '));
  }

  async function readSpreadsheet([file]: File[]) {
    setError('');
    setNotice('');
    setReading('Lendo a planilha.');
    try {
      const { rows, ignoredColumns } = await api.readSpreadsheet(file);
      if (items.length + rows.length > MAX_ROWS)
        throw new Error(`A lista aceita até ${MAX_ROWS} cadastros por vez. Importe os que já estão nela e depois envie esta planilha.`);
      setItems((current) => [...current, ...rows.map((l) => createItem(l))]);
      if (ignoredColumns.length) setNotice(`Colunas que o CRM não usa e ficaram de fora: ${ignoredColumns.join(', ')}.`);
    } catch (e) {
      setError(message(e));
    } finally {
      setReading('');
    }
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const { saved, reviews } = await api.importRows(chosen.map((i) => i.row));
      if (saved) {
        const ids = new Set(chosen.map((i) => i.id));
        setItems((current) => current.filter((i) => !ids.has(i.id)));
        setPage(0);
        showToast(saved === 1 ? '1 cadastro importado.' : `${saved} cadastros importados.`);
        void reload(); // not awaited: if the connection drops now, the button would stay loading
      } else {
        const byId = new Map(chosen.map((i, n) => [i.id, reviews[n]]));
        setItems((current) => current.map((i) => ({ ...i, review: byId.get(i.id) ?? i.review })));
      }
    } catch (e) {
      setError(message(e));
      reviewAgain(); // if the connection dropped after saving, the contacts show up as duplicates
    } finally {
      setSaving(false);
    }
  }

  const update = (id: number, part: Partial<Item>) => setItems((current) => current.map((i) => (i.id === id ? { ...i, ...part } : i)));
  function removeItem(item: Item) {
    const position = items.indexOf(item);
    setItems((current) => current.filter((i) => i.id !== item.id));
    showToast(`${item.row.name || 'Cadastro sem nome'} saiu da lista.`, () => setItems((current) => current.toSpliced(position, 0, item)));
  }
  const reviewing = reviewedKey !== rowsKey && !reviewError;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / PAGE_SIZE) - 1));

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" component="h1">Trazer meus clientes</Typography>
        <Typography color="textSecondary">Nada é gravado antes de você conferir.</Typography>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <SourceCard icon={<PhotoCameraRounded />} title="Está no papel"
          text={options?.photoEnabled === false
            ? 'A leitura de fotos ainda não está ativada neste sistema. Por enquanto, use a digitação rápida.'
            : 'Fotografe o caderno, a agenda ou as fichas. As fotos são enviadas à Anthropic, que faz a leitura por inteligência artificial.'}>
          <FileButton label="Enviar fotos" accept="image/*" multiple disabled={!options?.photoEnabled || !!reading} onPick={readPhotos} />
        </SourceCard>
        <SourceCard icon={<TableChartRounded />} title="Está em planilha" text="Excel ou CSV. As colunas podem estar em qualquer ordem, desde que tenham título.">
          <FileButton label="Enviar planilha" accept=".xlsx,.xls,.csv" disabled={!!reading} onPick={readSpreadsheet} />
          <Button href="/api/imports/template" download>Baixar modelo</Button>
        </SourceCard>
        <SourceCard icon={<EditNoteRounded />} title="Prefiro digitar" text="Digite um atrás do outro. Nome e telefone já bastam para uma pessoa.">
          <Button variant="contained" disabled={typing} onClick={() => setTyping(true)}>Começar</Button>
        </SourceCard>
      </Box>
      {reading && <Box role="status"><Typography sx={{ mb: 1 }}>{reading}</Typography><LinearProgress /></Box>}
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {reviewError && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={reviewAgain}>Tentar de novo</Button>}>
          Não foi possível conferir a lista. {reviewError}
        </Alert>
      )}
      {notice && <Alert severity="info" onClose={() => setNotice('')}>{notice}</Alert>}
      {typing && <QuickEntry onAdd={(l) => setItems((current) => [...current, createItem(l)])} onClose={() => setTyping(false)} />}

      {items.length > 0 && (
        <Card>
          <Stack direction="row" sx={{ p: 2.5, gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Box sx={{ mr: 'auto' }}>
              <Typography variant="h6" component="h2">Conferir ({items.length})</Typography>
              <Typography variant="body2" color={withErrors ? 'error' : 'textSecondary'}>
                {withErrors ? `Corrija ou desmarque ${withErrors === 1 ? 'o cadastro com pendência' : `os ${withErrors} cadastros com pendência`} para importar.` : reviewing ? 'Conferindo os dados.' : 'Abra um cadastro para corrigir os dados.'}
              </Typography>
            </Box>
            <Button color="error" disabled={saving} onClick={() => {
              const previous = items;
              setItems([]);
              showToast('Lista descartada.', () => setItems((current) => [...previous, ...current]));
            }}>Descartar lista</Button>
            <Button variant="contained" loading={saving} disabled={!chosen.length || withErrors > 0 || reviewedKey !== rowsKey || !!reading} onClick={save}>
              Importar {chosen.length}
            </Button>
          </Stack>
          <div inert={saving}>{/* an edit made while saving would be lost */}
            {items.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((i) => (
              <ReviewRow key={i.id} item={i} onChange={(part) => update(i.id, part)} onRemove={() => removeItem(i)} />
            ))}
          </div>
          {items.length > PAGE_SIZE && (
            <TablePagination component="div" count={items.length} page={currentPage} rowsPerPage={PAGE_SIZE} rowsPerPageOptions={[PAGE_SIZE]} onPageChange={(_, p) => setPage(p)} />
          )}
        </Card>
      )}
    </Stack>
  );
}

function SourceCard({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <Card sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Stack direction="row" sx={{ gap: 1, alignItems: 'center', color: 'primary.main' }}>
        {icon}<Typography variant="h6" component="h2" sx={{ color: 'text.primary' }}>{title}</Typography>
      </Stack>
      <Typography variant="body2" color="textSecondary" sx={{ flex: 1 }}>{text}</Typography>
      <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: 'wrap' }}>{children}</Stack>
    </Card>
  );
}

function FileButton({ label, accept, multiple, disabled, onPick }: { label: string; accept: string; multiple?: boolean; disabled: boolean; onPick: (a: File[]) => void }) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="contained" disabled={disabled} onClick={() => field.current!.click()}>{label}</Button>
      <input ref={field} type="file" hidden accept={accept} multiple={multiple} aria-label={label} onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = ''; // allows picking the same file again
        if (files.length) onPick(files);
      }} />
    </>
  );
}

function QuickEntry({ onAdd, onClose }: { onAdd: (l: ImportRow) => void; onClose: () => void }) {
  const [row, setRow] = useState(emptyRow());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(formRef);
  const focusFirst = () => formRef.current?.querySelector<HTMLInputElement>('[name=name]')?.focus();
  useEffect(focusFirst, []);
  return (
    <Card component="form" ref={formRef} noValidate sx={{ p: 2.5 }} onSubmit={async (e: React.FormEvent) => {
      e.preventDefault();
      setSending(true);
      try {
        const { reviews: [c] } = await api.reviewRows([row]);
        setErrors(c.errors);
        if (!Object.keys(c.errors).length) {
          onAdd(row);
          setRow({ ...emptyRow(row.type), status: row.status }); // keeps type and status for the next one
          focusFirst();
        } else focusError();
      } catch (error) {
        setErrors({ name: message(error) });
        focusError();
      } finally {
        setSending(false);
      }
    }}>
      <Typography variant="h6" component="h2" sx={{ mb: 2 }}>Digitação rápida</Typography>
      <ImportRowFields row={row} errors={errors} onChange={(l) => {
        const changed = (c: string) => l[c as keyof ImportRow] !== row[c as keyof ImportRow];
        setRow(l);
        setErrors((current) => Object.fromEntries(Object.entries(current).filter(([c]) => !changed(c))));
      }} />
      <Stack direction="row" sx={{ gap: 1, mt: 2, alignItems: 'center' }}>
        <Button type="submit" variant="contained" loading={sending}>Adicionar à lista</Button>
        <Button onClick={onClose}>Fechar</Button>
        <Typography variant="body2" color="textSecondary">Enter também adiciona.</Typography>
      </Stack>
    </Card>
  );
}

function ReviewRow({ item, onChange, onRemove }: { item: Item; onChange: (p: Partial<Item>) => void; onRemove: () => void }) {
  const [opened, setOpened] = useState(false);
  const { row, review: c } = item;
  const name = row.name || 'Sem nome';
  const phone = row.type === 'PERSON' ? row.phone : row.decisionMakerPhone || row.contactPhone || row.hrPhone;
  const errors = Object.values(c?.errors ?? {});
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', px: { xs: 1, sm: 2 }, py: 1 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Checkbox checked={item.included} onChange={(e) => onChange({ included: e.target.checked })} slotProps={{ input: { 'aria-label': `Importar ${name}` } }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{name}</Typography>
            <Chip size="small" color={row.type === 'PERSON' ? 'info' : 'warning'} variant="outlined" label={row.type === 'PERSON' ? 'Pessoa' : 'Empresa'} />
            {phone && <Typography variant="body2" color="textSecondary">{phone}</Typography>}
            {planOf(row) && <Typography variant="body2" color="textSecondary">{planOf(row)}</Typography>}
          </Stack>
          {errors.length > 0 && <Typography variant="body2" color="error">{errors.join(' ')}</Typography>}
          {c?.duplicate && <Typography variant="body2" color="warning">{c.duplicate}. Marque só se quiser duplicar.</Typography>}
          {item.uncertainty && <Typography variant="body2" color="textSecondary">Confira no papel: {item.uncertainty}</Typography>}
        </Box>
        <Button size="small" aria-expanded={opened} aria-label={`${opened ? 'Fechar' : 'Corrigir'} ${name}`} onClick={() => setOpened(!opened)}>{opened ? 'Fechar' : 'Corrigir'}</Button>
        <IconButton size="small" aria-label={`Tirar ${name} da lista`} onClick={onRemove}><DeleteRounded /></IconButton>
      </Stack>
      <Collapse in={opened} unmountOnExit>
        <Box sx={{ p: 2 }}><ImportRowFields row={row} errors={c?.errors ?? {}} onChange={(l) => onChange({ row: l })} /></Box>
      </Collapse>
    </Box>
  );
}
