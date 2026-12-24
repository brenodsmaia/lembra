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
import { api, ApiError, type Contact, type Status, type Kind } from '../api';
import { CONTACT_KINDS, nameOf, planOf, STATUS_LABELS } from '../contacts';
import { overdueText, formatDate, formatPhone } from '../formats';
import { useActions } from './actions';
import { useToast } from './Toasts';
import { DateField } from './DateField';
import { TextInput } from './TextInput';
import { DeleteDialog } from './DeleteDialog';
import { LoadError } from './LoadError';
import { useFocusError } from './focusError';

export type OpenedContact = { kind: Kind; id: number | null };
type Values = Record<string, string | null>;
type CloseRef = { current: () => void };

/** Side panel with the details of a person or company. Fills the screen on phones. */
export function ContactSheet({ opened, onClose }: { opened: OpenedContact | null; onClose: () => void }) {
  const [last, setLast] = useState(opened); // still drawn while the panel slides out
  if (opened && (opened.kind !== last?.kind || opened.id !== last.id)) setLast(opened);
  const requestClose: CloseRef = useRef(onClose);
  const shown = opened ?? last;
  return (
    <Drawer
      anchor="right" open={!!opened} onClose={() => requestClose.current()}
      slotProps={{
        transition: { onExited: () => setLast(null) },
        paper: { 'aria-labelledby': 'contact-sheet-title', role: 'dialog', sx: { width: { xs: '100%', sm: 460 }, borderRadius: { sm: '20px 0 0 20px' } } },
      }}
    >
      {shown && <ContactLoader key={`${shown.kind}-${shown.id}`} {...shown} onClose={onClose} requestClose={requestClose} />}
    </Drawer>
  );
}

type SheetProps = OpenedContact & { onClose: () => void; requestClose: CloseRef };

function ContactLoader({ kind, id, onClose, requestClose }: SheetProps) {
  const { data, error, refetch } = useQuery({ queryKey: ['contact', kind, id], queryFn: () => api.get(kind, id!), enabled: id !== null, gcTime: 0 });
  useEffect(() => { requestClose.current = onClose; });
  if (id === null || data) return <ContactForm kind={kind} contact={data ?? null} onClose={onClose} requestClose={requestClose} />;
  return (
    <Stack spacing={2} sx={{ p: 3 }}>
      <SheetHeader title={CONTACT_KINDS[kind].editLabel} onClose={onClose} />
      {error ? <LoadError error={error} retry={refetch} /> : <CircularProgress aria-label="Carregando" />}
    </Stack>
  );
}

function SheetHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1 }}>
      <Typography id="contact-sheet-title" variant="h5" component="h2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{title}</Typography>
      <IconButton aria-label="Fechar" onClick={onClose} sx={{ mt: -0.5, mr: -1 }}><CloseRounded /></IconButton>
    </Stack>
  );
}

/** Date the last contact takes by itself on a new contact, until the user picks another one. */
const suggestedLastContact = (v: Values) => (v.status === 'LEAD' ? dayjs().format('YYYY-MM-DD') : v.planDate);

type FormProps = { kind: Kind; contact: Contact | null; onClose: () => void; requestClose: CloseRef };

/** A new contact has a create button. An existing one saves by itself when leaving each field. */
function ContactForm({ kind, contact, onClose, requestClose }: FormProps) {
  const config = CONTACT_KINDS[kind];
  const { reload } = useActions();
  const showToast = useToast();
  const [initial] = useState<Values>(() => ({
    ...Object.fromEntries(config.fields.map((c) => {
      const text = String(contact?.[c.id] ?? '');
      return [c.id, c.format ? c.format(text) : text];
    })),
    status: contact?.status ?? 'CLIENT',
    planDate: contact?.planDate ?? null,
    lastContact: contact?.lastContact ?? null,
  }));
  const [v, setV] = useState(initial);
  const latest = useRef(initial); // always the newest value, even before the screen redraws
  const saved = useRef(JSON.stringify(initial));
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // one save at a time, in order
  const mounted = useRef(true);
  const discard = useRef(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(formRef);
  const changed = () => JSON.stringify(latest.current) !== saved.current;
  const today = dayjs().format('YYYY-MM-DD');

  function update(changes: Values) {
    latest.current = { ...latest.current, ...changes };
    setV(latest.current);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !(c in changes))));
  }

  /** On a new contact, the last contact follows the status and plan date, without replacing what the user picked. */
  function updateTracking(changes: Values) {
    const previous = latest.current;
    const follows = !contact && previous.lastContact === suggestedLastContact(previous);
    update({ ...changes, ...(follows && { lastContact: suggestedLastContact({ ...previous, ...changes }) }) });
  }

  /** Saves what changed. Returns false if something was left unsaved. */
  function save(): Promise<boolean> {
    const attempt = queue.current.then(async () => {
      const data = latest.current;
      const text = JSON.stringify(data);
      if (contact && text === saved.current) {
        setSaveState((e) => (e === 'error' ? 'saved' : e)); // back to the value that was already saved
        setFormError('');
        return true;
      }
      setSaveState('saving');
      setFormError('');
      try {
        await api.save(kind, contact?.id ?? null, data);
        saved.current = text;
        setErrors({});
        setSaveState('saved');
        void reload();
        return true;
      } catch (e) {
        const fields = e instanceof ApiError ? e.fields : {};
        const message = e instanceof Error ? e.message : 'Não foi possível salvar.';
        setErrors(fields);
        if (!Object.keys(fields).length) setFormError(message);
        setSaveState('error');
        if (!mounted.current) showToast(`A última mudança em ${nameOf(kind, contact!)} não foi salva. ${Object.values(fields)[0] ?? message}`);
        return false;
      }
    });
    queue.current = attempt;
    return attempt;
  }
  const autoSave = () => { if (contact) void save(); };

  async function create() {
    if (saveState === 'saving') return;
    if (!await save()) return focusError();
    discard.current = true;
    showToast('Cadastro salvo.');
    onClose();
  }

  async function close() {
    if (contact ? !await save() : changed()) {
      if (!window.confirm(contact ? 'A última mudança não foi salva. Fechar mesmo assim?' : 'Este cadastro ainda não foi salvo. Fechar e descartar?')) return;
    }
    discard.current = true;
    onClose();
  }
  useEffect(() => { requestClose.current = () => void close(); });

  // Left with the Back button: save what was missing.
  const onLeave = useRef(() => {});
  onLeave.current = () => { if (contact && !discard.current && changed()) void save(); };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; onLeave.current(); };
  }, []);

  const phones = contact ? config.fields.filter((c) => c.phone && contact[c.id]) : [];
  const dateField = (field: 'planDate' | 'lastContact', label: string, hint?: string) => (
    <DateField
      value={v[field]} label={label} description={label.toLowerCase()} error={errors[field]} hint={hint}
      onChange={async (iso) => {
        if (field === 'planDate') updateTracking({ planDate: iso });
        else update({ lastContact: iso });
        autoSave();
        return true;
      }}
    />
  );

  return (
    <form
      ref={formRef} noValidate style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
      onSubmit={(e) => { e.preventDefault(); if (contact) void save(); else void create(); }}
      onBlur={(e) => {
        const field = e.target.closest('.MuiFormControl-root');
        // Only when leaving the field: open lists and calendars are outside the form and do not count.
        if (field && formRef.current!.contains(field) && !field.contains(e.relatedTarget)) autoSave();
      }}
    >
      <Box sx={{ p: 3, pb: 2 }}>
        <SheetHeader title={contact ? v[kind === 'people' ? 'name' : 'tradeName'] || config.editLabel : config.newLabel} onClose={() => void close()} />
        {contact && (
          <>
            <Typography color="textSecondary">{planOf(v) || 'Plano não informado'}</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
              {phones.map((c) => (
                <Chip key={c.id} component="a" clickable color="primary" variant="outlined" icon={<PhoneRounded />} href={`tel:+55${contact[c.id]}`}
                  label={formatPhone(String(contact[c.id]))} aria-label={`Ligar para ${c.label.toLowerCase()}, ${formatPhone(String(contact[c.id]))}`} />
              ))}
            </Stack>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 2, mt: 2 }}>
              <Button variant="contained" startIcon={<CheckRounded />} disabled={v.lastContact === today}
                onClick={() => { update({ lastContact: today }); void save(); }}>Falei hoje</Button>
              <Typography variant="body2" color={contact.nextContact < today ? 'error' : 'textSecondary'}>{overdueText(contact.nextContact, today) || `Próximo contato em ${formatDate(contact.nextContact)}`}</Typography>
            </Stack>
          </>
        )}
      </Box>
      <Divider />
      <Stack spacing={2.5} sx={{ p: 3, flex: 1, overflowY: 'auto' }}>
        {config.fields.map((c, i) => (
          <TextInput
            key={c.id} options={c.options} label={c.label} required={c.required} autoFocus={i === 0 && !contact} placeholder={c.hint}
            value={v[c.id] ?? ''} error={!!errors[c.id]} helperText={errors[c.id] ?? c.help} type={c.phone ? 'tel' : 'text'}
            onChange={(t) => update({ [c.id]: c.format ? c.format(t) : t })}
            {...(c.digitsOnly && { slotProps: { htmlInput: { inputMode: 'numeric' } } })}
          />
        ))}
        <ToggleButtonGroup
          exclusive fullWidth color="primary" value={v.status} aria-label="Situação"
          onChange={(_, s: Status | null) => { if (s) { updateTracking({ status: s }); autoSave(); } }}
        >
          {(Object.keys(STATUS_LABELS) as Status[]).map((s) => <ToggleButton key={s} value={s}>{STATUS_LABELS[s]}</ToggleButton>)}
        </ToggleButtonGroup>
        {v.status === 'CLIENT' && dateField('planDate', 'Data de geração do plano')}
        {dateField('lastContact', 'Data do último contato', 'O próximo lembrete é contado a partir desta data.')}
        {contact && <Button color="error" sx={{ alignSelf: 'flex-start' }} onClick={() => setDeleting(true)}>Excluir cadastro</Button>}
      </Stack>
      <Divider />
      <Box sx={{ px: 3, py: 2 }}>
        {formError && (
          <Alert severity="error" sx={{ mb: 1 }} action={contact && <Button color="inherit" size="small" onClick={() => void save()}>Tentar de novo</Button>}>{formError}</Alert>
        )}
        {contact ? (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, minHeight: 36 }}>
            <Typography variant="body2" role="status" color={saveState === 'error' ? 'error' : 'textSecondary'} sx={{ flex: 1 }}>
              {{ idle: 'O que você mudar é salvo sozinho.', saving: 'Salvando...', saved: 'Tudo salvo.', error: 'Ainda não salvo. Confira o que está em vermelho.' }[saveState]}
            </Typography>
            {JSON.stringify(v) !== JSON.stringify(initial) && <Button size="small" onClick={() => { update(initial); void save(); }}>Desfazer mudanças</Button>}
          </Stack>
        ) : <Button type="submit" variant="contained" size="large" fullWidth loading={saveState === 'saving'}>Cadastrar</Button>}
      </Box>
      {deleting && contact && (
        <DeleteDialog kind={kind} contacts={[contact]} onClose={() => setDeleting(false)} onDeleted={() => { discard.current = true; onClose(); }} />
      )}
    </form>
  );
}
