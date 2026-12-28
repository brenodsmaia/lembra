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
import { ConfirmCloseDialog } from './ConfirmCloseDialog';
import { useLayer } from './layer';
import { LoadError } from './LoadError';
import { useFocusError } from './focusError';

export type OpenedContact = { kind: Kind; id: number | null };
type Values = Record<string, string | null>;
type CloseRef = { current: () => void };
const isSame = (a: OpenedContact | null, b: OpenedContact | null) => a?.kind === b?.kind && a?.id === b?.id;

/** Side panel with the details of a person or company. Fills the screen on phones. */
export function ContactSheet({ opened, onClose, onReopen, loggedOut }: {
  opened: OpenedContact | null; onClose: () => void; onReopen: (c: OpenedContact) => void; loggedOut: boolean;
}) {
  const [last, setLast] = useState(opened); // still drawn while the panel slides out
  const [unsaved, setUnsaved] = useState(false); // new contact with changes: stays on screen even after the Back button
  if (opened && !unsaved && !isSame(opened, last)) setLast(opened);
  const requestClose: CloseRef = useRef(onClose);
  const shown = unsaved ? last : opened ?? last;
  const open = !!opened || unsaved;
  const [wasOpen, setWasOpen] = useState(open);
  const [opening, setOpening] = useState(0); // a new contact always starts empty, even if the previous one is still sliding out
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening(opening + 1);
  }
  return (
    <Drawer
      anchor="right" open={open} onClose={() => requestClose.current()}
      slotProps={{
        transition: { onExited: () => setLast(null) },
        paper: { 'aria-labelledby': 'contact-sheet-title', role: 'dialog', sx: { width: { xs: '100%', sm: 460 }, borderRadius: { sm: '20px 0 0 20px' } } },
      }}
    >
      {shown && <ContactLoader key={`${shown.kind}-${shown.id ?? `new-${opening}`}`} {...shown} onClose={onClose} requestClose={requestClose}
        left={!isSame(opened, shown)} onReopen={() => onReopen(shown)} setUnsaved={setUnsaved} loggedOut={loggedOut} />}
    </Drawer>
  );
}

type CloseProps = {
  onClose: () => void; requestClose: CloseRef;
  left: boolean; // the Back button already took the sheet out of the address
  onReopen: () => void; setUnsaved: (unsaved: boolean) => void;
  loggedOut: boolean; // the login is on top: it goes first
};

function ContactLoader({ kind, id, ...closeProps }: OpenedContact & CloseProps) {
  const { onClose, requestClose } = closeProps;
  const { data, error, refetch } = useQuery({ queryKey: ['contact', kind, id], queryFn: () => api.get(kind, id!), enabled: id !== null, gcTime: 0 });
  const ready = id === null || !!data;
  useEffect(() => { if (!ready) requestClose.current = onClose; }); // once ready, the form decides
  if (ready) return <ContactForm kind={kind} contact={data ?? null} {...closeProps} />;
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

const SLOW_SAVE = 30_000;

type FormProps = CloseProps & { kind: Kind; contact: Contact | null };

/** A new contact has a create button. An existing one saves by itself when leaving each field. */
function ContactForm({ kind, contact, onClose, requestClose, left, onReopen, setUnsaved, loggedOut }: FormProps) {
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
  const [done, setDone] = useState(false); // closing for good: nothing else to ask or save
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [asking, setAsking] = useState(false); // tried to close with something unsaved
  const [slow, setSlow] = useState(false); // the server is taking too long: closing no longer waits for it
  const closing = useRef(false);
  const lastField = useRef<HTMLElement>(null);
  const resuming = useRef(false);
  const deleting = useLayer<true>();
  const formRef = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(formRef);
  const changed = () => JSON.stringify(latest.current) !== saved.current;
  const unsaved = !contact && !done && JSON.stringify(v) !== saved.current;
  const confirming = (saveState !== 'saving' || slow) && !loggedOut && (contact ? asking && !left : unsaved && (asking || left));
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
        if (!mounted.current) showToast(`${contact ? `A última mudança em ${nameOf(kind, contact)} não foi salva.` : 'O cadastro não foi salvo.'} ${Object.values(fields)[0] ?? message}`);
        return false;
      }
    });
    queue.current = attempt;
    return attempt;
  }
  // The dialog takes the focus from the field: saving then would hide the dialog, bring the focus back and start over.
  const autoSave = () => { if (contact && !confirming && !done) void save(); };

  async function create() {
    if (saveState === 'saving' || done) return;
    if (!await save()) return focusError();
    showToast('Cadastro salvo.');
    leave();
  }

  function leave() {
    setDone(true);
    if (mounted.current) onClose();
  }

  async function close() {
    if (closing.current) return;
    closing.current = true;
    if (formRef.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); // a typed date only counts on leaving the field
    const ask = contact ? !await save() : changed();
    closing.current = false;
    if (ask) setAsking(true);
    else leave();
  }
  useEffect(() => { requestClose.current = () => void close(); });

  useEffect(() => { if (!left) setDone(false); }, [left]); // came back with Forward while the panel was sliding out
  useEffect(() => {
    setUnsaved(unsaved);
    if (!unsaved) return setAsking(false);
    const hold = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', hold);
    return () => window.removeEventListener('beforeunload', hold);
  }, [unsaved, setUnsaved]);

  useEffect(() => {
    if (saveState !== 'saving') return;
    const timer = setTimeout(() => setSlow(true), SLOW_SAVE);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [saveState]);

  function resume() {
    resuming.current = true;
    setAsking(false);
    if (left) onReopen(); // a new step in the history, so the next Back asks again
  }
  useEffect(() => { // only after the dialog is gone, because it holds the focus
    if (confirming || !resuming.current) return;
    resuming.current = false;
    if (Object.keys(errors).length) focusError();
    else lastField.current?.focus();
  });

  // Left with the Back button: save what was missing.
  const onLeave = useRef(() => {});
  onLeave.current = () => { if (contact && !done && changed()) void save(); };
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
        const form = e.currentTarget; // not the ref, which is empty while StrictMode mounts twice
        if (form.contains(e.target) && e.target.closest('.MuiFormControl-root, .MuiToggleButton-root')) lastField.current = e.target;
        const field = e.target.closest('.MuiFormControl-root');
        // Only when leaving the field: open lists and calendars are outside the form and do not count.
        if (field && form.contains(field) && !field.contains(e.relatedTarget)) autoSave();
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
            {...(c.multiline && { multiline: true, minRows: 3, maxRows: 10 })}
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
        {contact && <Button color="error" sx={{ alignSelf: 'flex-start' }} onClick={() => deleting.show(true)}>Excluir cadastro</Button>}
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
      {deleting.data && contact && <DeleteDialog kind={kind} contacts={[contact]} onClose={deleting.hide} onDeleted={leave} />}
      {confirming && (
        <ConfirmCloseDialog
          {...(contact ? { title: 'Fechar sem salvar?', text: 'A última mudança não foi salva.', confirm: 'Fechar sem salvar' }
            : saveState === 'saving' ? { title: 'Fechar sem esperar?', text: 'O servidor está demorando para responder. O cadastro ainda pode ser salvo: confira na lista antes de cadastrar de novo.', confirm: 'Fechar' }
            : { title: 'Descartar este cadastro?', text: 'O que você digitou ainda não foi salvo.', confirm: 'Descartar' })}
          onContinue={resume} onConfirm={leave}
        />
      )}
    </form>
  );
}
