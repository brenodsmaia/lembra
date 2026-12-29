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
import { useContext, useEffect, useRef, useState } from 'react';
import { api, ApiError, isContact, type Contact, type Status, type Kind } from '../api';
import { CONTACT_KINDS, nameOf, planOf, STATUS_LABELS, type Values } from '../contacts';
import { overdueText, formatDate, formatPhone } from '../formats';
import { AliveContext, useActions, watchSheet, type OpenSheet } from './actions';
import { Conversations } from './Conversations';
import { useToast } from './Toasts';
import { DateField } from './DateField';
import { TextInput } from './TextInput';
import { DeleteDialog } from './DeleteDialog';
import { ConfirmCloseDialog } from './ConfirmCloseDialog';
import { ConflictAlert } from './ConflictAlert';
import { useLayer } from './layer';
import { LoadError } from './LoadError';
import { useFocusError } from './focusError';
import { LastNote } from './LastNote';
import { useConversations } from './useConversations';

export type OpenedContact = { kind: Kind; id: number | null };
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

/** How long the form waits for the notes once the contact is here. */
const NOTES_WAIT = 1000;

function ContactLoader({ kind, id, ...closeProps }: OpenedContact & CloseProps) {
  const { onClose, requestClose } = closeProps;
  const { data, error, refetch } = useQuery({ queryKey: ['contact', kind, id], queryFn: () => api.get(kind, id!), enabled: id !== null, gcTime: 0 });
  const notes = useConversations(kind, id); // asked for along with the contact, so both usually show at once
  const [waited, setWaited] = useState(false);
  const arrived = !!data;
  useEffect(() => {
    if (!arrived) return;
    const timer = setTimeout(() => setWaited(true), NOTES_WAIT);
    return () => clearTimeout(timer);
  }, [arrived]);
  const [opened, setOpened] = useState(id === null);
  const ready = opened || (arrived && (!!notes.data || notes.isError || waited));
  // Never back: trying the notes again makes them "pending", and that must not take down a form being typed in.
  if (ready && !opened) setOpened(true);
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

function toValues(kind: Kind, contact: Contact | null): Values {
  return {
    ...Object.fromEntries(CONTACT_KINDS[kind].fields.map((c) => {
      const text = String(contact?.[c.id] ?? '');
      return [c.id, c.format ? c.format(text) : text];
    })),
    status: contact?.status ?? 'CLIENT',
    planDate: contact?.planDate ?? null,
    lastContact: contact?.lastContact ?? null,
  };
}

/** Status and plan date are one value: they are compared, updated and chosen together. */
const together = (field: string) => (field === 'status' ? ['status', 'planDate'] : [field]);
const pick = (v: Values, keys: string[]): Values => Object.fromEntries(keys.map((k) => [k, v[k]]));
/** Each value of the form once: the plan date goes with the status. */
const fieldsOf = (v: Values) => Object.keys(v).filter((k) => k !== 'planDate');
/** A lead comes back without a plan date; the screen keeps it in case the user switches back. */
const shownFrom = (answer: Values, field: string) => pick(answer, field === 'status' && answer.status === 'LEAD' ? ['status'] : together(field));
/** Compares as the server does: spaces at the ends do not count, and a lead has no plan date, even if the screen still remembers one. */
function sameAt(a: Values, b: Values, keys = Object.keys(a)) {
  const value = (v: Values, k: string) => (k === 'planDate' && v.status === 'LEAD' ? null : v[k]?.trim());
  return keys.every((k) => value(a, k) === value(b, k));
}

/**
 * After an existing contact is saved: what goes on screen, what the next save compares with
 * and what "Desfazer mudanças" must now return to.
 * "editing" has the date fields in use: what is typed there has not reached "screen" yet.
 */
function afterSave(screen: Values, sent: Values, sentBase: Values, answer: Values, editing: Set<string>) {
  const next = { screen: { ...screen }, base: { ...answer }, undo: {} as Values, shown: [] as string[], held: [] as string[] };
  for (const field of fieldsOf(answer)) {
    const keys = together(field);
    const busy = keys.some((k) => editing.has(k));
    if (!busy && sameAt(screen, sent, keys)) {
      // Text that only differs by spaces stays as it is: the user may be between two words.
      for (const [k, value] of Object.entries(shownFrom(answer, field))) if (value?.trim() !== screen[k]?.trim()) next.screen[k] = value;
      next.shown.push(field);
    } else {
      // Changed or being edited while saving: the user has not seen the answer, so the next save must still compare with what was sent.
      Object.assign(next.base, pick(sent, keys));
      if (busy) next.held.push(field);
    }
    // Came from somewhere else, so undoing must not bring the old value back.
    if (sameAt(sent, sentBase, keys) && !sameAt(answer, sentBase, keys)) Object.assign(next.undo, pick(answer, keys));
  }
  return next;
}

/** A save refused because these fields were also changed somewhere else. */
type Conflict = { fields: string[]; current: Values };

type FormProps = CloseProps & { kind: Kind; contact: Contact | null };

/** A new contact has a create button. An existing one saves by itself when leaving each field. */
function ContactForm({ kind, contact, onClose, requestClose, left, onReopen, setUnsaved, loggedOut }: FormProps) {
  const config = CONTACT_KINDS[kind];
  const { reload, talkedToday, openNote, openReturn } = useActions();
  const [talking, setTalking] = useState(false); // a second tap would lose what "Desfazer" goes back to
  const showToast = useToast();
  const alive = useContext(AliveContext);
  const [initial, setInitial] = useState(() => toValues(kind, contact)); // where "Desfazer mudanças" goes back to
  const [v, setV] = useState(initial);
  const latest = useRef(initial); // always the newest value, even before the screen redraws
  // What the form loaded or saved last. Not the "contact" prop: it reloads by itself and would hide a conflict.
  const base = useRef(initial);
  const unsure = useRef<Values>({}); // sent without a conclusive answer: the server may have stored it
  const stored = useRef(initial); // what the server answered last
  const editing = useRef(new Set<string>()); // date fields in use
  const held = useRef(new Set<string>()); // fields whose answer waits for the date edit to end
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const pending = useRef<Conflict | null>(null); // same as "conflict", read by saves already in the queue
  const conflictRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // one save at a time, in order
  const mounted = useRef(true);
  const [done, setDone] = useState(false); // closing for good: nothing else to ask or save
  const [deleted, setDeleted] = useState(false); // its notes now answer "not found", which is no failure to tell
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
  const changed = () => !sameAt(latest.current, baseFor(latest.current));
  const unsaved = !contact && !done && !sameAt(v, base.current);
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

  /**
   * What the next save compares with. A value put back to what it was, after a save that may have reached
   * the server, compares with what was sent then: otherwise it would not be sent again.
   */
  function baseFor(screen: Values) {
    let next = base.current;
    for (const field of fieldsOf(unsure.current)) {
      const keys = together(field);
      if (sameAt(screen, base.current, keys)) next = { ...next, ...pick(unsure.current, keys) };
    }
    return next;
  }

  function showConflict(next: Conflict | null) {
    pending.current = next;
    setConflict(next);
  }

  /** For a save that fails after the sheet is gone. */
  const warnNotSaved = (reason: string) => showToast(`${contact ? `A última mudança em ${nameOf(kind, contact)} não foi salva.` : 'O cadastro não foi salvo.'} ${reason}`);

  /**
   * Saves what changed. Returns false if something was left unsaved.
   * "force" sends even with nothing new, to bring what was stored somewhere else.
   */
  function save(force = false): Promise<boolean> {
    const attempt = queue.current.then(async () => {
      // The tab is of another account now: sending would use its session, so the edit is dropped without a word.
      if (contact && !alive()) return false;
      // Nothing goes to the server until the user chooses which values stay.
      if (pending.current) {
        setSaveState('error');
        if (!mounted.current) warnNotSaved('Este cadastro foi alterado em outra tela.');
        return false;
      }
      const data = latest.current;
      const known = base.current;
      const sentBase = baseFor(data);
      if (contact && !force && sameAt(data, sentBase)) {
        setSaveState((e) => (e === 'error' ? 'saved' : e)); // back to the value that was already saved
        setFormError('');
        return true;
      }
      setSaveState('saving');
      setFormError('');
      try {
        const answer = await api.save(kind, contact?.id ?? null, data, contact ? sentBase : undefined);
        if (contact) {
          stored.current = toValues(kind, answer);
          unsure.current = {};
          const next = afterSave(latest.current, data, sentBase, stored.current, editing.current);
          for (const field of next.shown) held.current.delete(field);
          for (const field of next.held) held.current.add(field);
          base.current = next.base;
          latest.current = next.screen;
          setV(next.screen);
          setInitial((i) => ({ ...i, ...next.undo }));
        } else {
          base.current = data;
        }
        setErrors({});
        setSaveState('saved');
        void reload();
        return true;
      } catch (e) {
        const fields = e instanceof ApiError ? e.fields : {};
        const message = e instanceof Error ? e.message : 'Não foi possível salvar.';
        setErrors(fields);
        // No answer, or a failure of the server or of the way to it: it may have stored what was sent.
        if (contact && (!(e instanceof ApiError) || e.status === 0 || e.status >= 500)) {
          for (const field of fieldsOf(data)) {
            if (!sameAt(data, known, together(field))) Object.assign(unsure.current, pick(data, together(field)));
          }
        }
        if (contact && e instanceof ApiError && e.status === 409 && isContact(e.current)) {
          stored.current = toValues(kind, e.current);
          showConflict({ fields: Object.keys(fields), current: stored.current });
        } else if (!Object.keys(fields).length) setFormError(message);
        setSaveState('error');
        if (!mounted.current) warnNotSaved(Object.values(fields)[0] ?? message);
        return false;
      }
    });
    queue.current = attempt;
    return attempt;
  }

  /** Answers the conflict, for all its fields at once, and saves the rest. */
  function choose(keepTyped: boolean) {
    const open = pending.current;
    if (!open) return;
    const keys = open.fields.flatMap(together);
    const chosen = pick(open.current, keys);
    base.current = { ...base.current, ...chosen };
    for (const k of keys) delete unsure.current[k]; // the server has just said what it holds
    setInitial((i) => ({ ...i, ...chosen }));
    if (!keepTyped) update(chosen);
    setErrors({});
    showConflict(null);
    statusRef.current?.focus(); // the button that had the focus is about to disappear
    void save(true);
  }

  /**
   * While a date is being edited, what came from somewhere else is not put on screen: it would erase the typing.
   * After the edit, shows it if the user changed nothing. Otherwise the next save compares and asks.
   */
  function editDate(dateField: string, inUse: boolean) {
    if (inUse) return void editing.current.add(dateField);
    if (!editing.current.delete(dateField)) return;
    queue.current = queue.current.then(() => { // after the saves on their way
      const field = dateField === 'planDate' ? 'status' : dateField;
      const keys = together(field);
      if (editing.current.has(dateField) || !held.current.has(field)) return;
      if (!sameAt(latest.current, baseFor(latest.current), keys)) return;
      held.current.delete(field);
      // It came from somewhere else, so "Desfazer mudanças" must not bring the old value back.
      if (!sameAt(stored.current, base.current, keys)) {
        const arrived = pick(stored.current, keys);
        setInitial((i) => ({ ...i, ...arrived }));
      }
      base.current = { ...base.current, ...pick(stored.current, keys) };
      update(shownFrom(stored.current, field));
    });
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
    if (conflict) conflictRef.current?.focus();
    else if (Object.keys(errors).length) focusError();
    else lastField.current?.focus();
  });

  // Left with the Back button: save what was missing.
  const onLeave = useRef(() => {});
  onLeave.current = () => { if (contact && !done && changed()) void save(); };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; onLeave.current(); };
  }, []);

  /**
   * "Falei hoje", the note dialog and their "Desfazer" change the last contact outside this form.
   * The save with "force" brings it here the same way as a change made on another screen.
   */
  const goingAway = useRef(false); // closed, or asking about it: what was typed may be about to be discarded
  goingAway.current = done || asking || left;
  const follow = useRef<OpenSheet>(null);
  follow.current = {
    hold: async () => {
      await save();
      const typed = latest.current.lastContact;
      return () => {
        queue.current = queue.current.then(() => {
          // A date that could not be saved is now replaced by today: sent later, it would look like a conflict.
          if (latest.current.lastContact !== typed || pending.current?.fields.includes('lastContact')) return;
          delete unsure.current.lastContact;
          if (typed !== base.current.lastContact) update({ lastContact: base.current.lastContact });
        });
      };
    },
    refresh: () => save(true),
    check: () => void api.get(kind, contact!.id).then((c) => {
      if (mounted.current && !closing.current && !goingAway.current && c.lastContact !== stored.current.lastContact) void save(true);
    }).catch(() => {}),
  };
  useEffect(() => {
    if (!contact) return;
    return watchSheet(kind, contact.id, { hold: () => follow.current!.hold(), refresh: () => follow.current!.refresh(), check: () => follow.current!.check() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phones = contact ? config.fields.filter((c) => c.phone && contact[c.id]) : [];
  const dateField = (field: 'planDate' | 'lastContact', label: string, hint?: string) => (
    <DateField
      value={v[field]} label={label} description={label.toLowerCase()} error={errors[field]} hint={hint}
      onEditing={(inUse) => editDate(field, inUse)}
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
              <Button variant="contained" startIcon={<CheckRounded />} loading={talking} sx={{ minHeight: 44, flexShrink: 0 }}
                disabled={contact.lastContact === today && !(contact.returnDate && contact.returnDate <= today)}
                onClick={async () => {
                  setTalking(true);
                  await talkedToday(kind, contact.id, nameOf(kind, contact));
                  setTalking(false);
                }}>Falei hoje</Button>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color={contact.nextContact < today ? 'error' : 'textSecondary'}>
                  {overdueText(contact.nextContact, today, contact.returnDate) || (contact.returnDate ? `Retorno marcado em ${formatDate(contact.returnDate)}` : `Próximo contato em ${formatDate(contact.nextContact)}`)}
                </Typography>
                <Button sx={{ minHeight: 44, ml: -1 }} onClick={() => openReturn({ kind, id: contact.id, name: nameOf(kind, contact), returnDate: contact.returnDate })}>
                  {contact.returnDate ? 'Mudar retorno' : 'Marcar retorno'}
                </Button>
              </Box>
            </Stack>
          </>
        )}
      </Box>
      <Divider />
      <Stack spacing={2.5} sx={{ p: 3, flex: 1, overflowY: 'auto' }}>
        {contact && <LastNote kind={kind} id={contact.id} deleted={deleted} />}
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
        {dateField('lastContact', 'Data do último contato', contact?.returnDate ? 'Há um retorno marcado. O próximo contato é no dia dele.' : 'O próximo lembrete é contado a partir desta data.')}
        {contact && <Conversations kind={kind} id={contact.id} deleted={deleted} onNote={() => openNote({ kind, id: contact.id, name: nameOf(kind, contact), returnDate: contact.returnDate })} />}
        {contact && <Button color="error" sx={{ alignSelf: 'flex-start' }} onClick={() => deleting.show(true)}>Excluir cadastro</Button>}
      </Stack>
      <Divider />
      <Box sx={{ px: 3, py: 2 }}>
        {conflict && <ConflictAlert ref={conflictRef} kind={kind} fields={conflict.fields} stored={conflict.current} typed={v} onChoose={choose} />}
        {formError && (
          <Alert severity="error" sx={{ mb: 1 }} action={contact && <Button color="inherit" size="small" onClick={() => void save()}>Tentar de novo</Button>}>{formError}</Alert>
        )}
        {contact ? (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, minHeight: 36 }}>
            <Typography ref={statusRef} tabIndex={-1} variant="body2" role="status" color={saveState === 'error' ? 'error' : 'textSecondary'} sx={{ flex: 1 }}>
              {conflict ? 'Ainda não salvo. Escolha o que manter.'
                : { idle: 'O que você mudar é salvo sozinho.', saving: 'Salvando...', saved: 'Tudo salvo.', error: 'Ainda não salvo. Confira o que está em vermelho.' }[saveState]}
            </Typography>
            {!conflict && !sameAt(v, initial) && <Button size="small" onClick={() => { update(initial); void save(); }}>Desfazer mudanças</Button>}
          </Stack>
        ) : <Button type="submit" variant="contained" size="large" fullWidth loading={saveState === 'saving'}>Cadastrar</Button>}
      </Box>
      {deleting.data && contact && <DeleteDialog kind={kind} contacts={[contact]} onClose={deleting.hide} onDeleted={() => { setDeleted(true); leave(); }} />}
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
