import BusinessRounded from '@mui/icons-material/BusinessRounded';
import CakeRounded from '@mui/icons-material/CakeRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import EventRounded from '@mui/icons-material/EventRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import Alert from '@mui/material/Alert';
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
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Task, type Kind } from '../api';
import { planOf, STATUS_LABELS } from '../contacts';
import { useActions } from '../components/actions';
import { useEmailStatus } from '../components/emailStatus';
import { focusTitle } from '../components/focusTitle';
import { LoadError } from '../components/LoadError';
import type { OpenedContact } from '../components/ContactSheet';
import { RemindersDialog } from '../components/RemindersDialog';
import { CallButton } from '../components/CallButton';
import { useLayer } from '../components/layer';
import { useWideScreen } from '../components/wideScreen';
import { overdueText, formatDate } from '../formats';

type OpenHandler = (a: OpenedContact) => void;
const ISO = 'YYYY-MM-DD';
const STEP = 10;
const kindOf = (t: Task): Kind => (t.source === 'PERSON' ? 'people' : 'companies');
const colorOf = (t: Task) => (t.type === 'BIRTHDAY' ? 'secondary' : t.source === 'PERSON' ? 'info' : 'warning');
const keyOf = (t: Task) => `${t.type}-${t.source}-${t.contactId}`;

type ReminderProps = { email: string; reminderClosed: boolean; closeReminder: () => void };

export function ScheduleScreen({ openContact, email, reminderClosed, closeReminder }: { openContact: OpenHandler } & ReminderProps) {
  const wide = useWideScreen();
  const [today, setToday] = useState(() => dayjs().format(ISO));
  const [tab, setTab] = useState<'today' | 'month'>('today'); // phones only
  const [otherDay, setOtherDay] = useState<string | null>(null); // null = today
  const [otherMonth, setOtherMonth] = useState<dayjs.Dayjs | null>(null); // null = current month
  const reminders = useLayer<true>();
  const day = otherDay ?? today;
  useEffect(() => { // screen left open from one day to the next
    const refreshToday = () => setToday(dayjs().format(ISO));
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', refreshToday);
    return () => { window.removeEventListener('focus', refreshToday); document.removeEventListener('visibilitychange', refreshToday); };
  }, []);

  const month = <MonthCalendar month={otherMonth ?? dayjs(today).startOf('month')} changeMonth={setOtherMonth} day={day} choose={(d) => setOtherDay(d === today ? null : d)} />;
  const heading = useRef<HTMLHeadingElement>(null);
  const emailStatus = useEmailStatus();
  const reminder = emailStatus === 'pending' && !reminderClosed
    && <EmailReminder email={email} onClose={() => { closeReminder(); focusTitle(heading.current); }} />;
  const goBack = () => { setOtherDay(null); setOtherMonth(null); };
  return (
    <>
      {wide ? (
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography ref={heading} variant="h5" component="h1" tabIndex={-1} sx={{ outline: 'none' }}>Agenda</Typography>
            <Button variant="outlined" startIcon={<TuneRounded />} onClick={() => reminders.show(true)} sx={{ minHeight: 44, px: 2.5 }}>Lembretes</Button>
          </Stack>
          {reminder}
          <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <DayTasks key={day} day={day} openContact={openContact} goBack={goBack} />
            <Box sx={{ position: 'sticky', top: 88, maxHeight: 'calc(100vh - 104px)', overflowY: 'auto', borderRadius: '20px' }}>{month}</Box>
          </Box>
        </Stack>
      ) : (
        <>
          <Typography ref={heading} component="h1" tabIndex={-1} sx={visuallyHidden}>Agenda</Typography>
          <Stack direction="row" sx={{ alignItems: 'center', mx: -2, mt: -3, mb: 1.5, px: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
            <Tabs value={tab} onChange={(_, a) => setTab(a)} variant="fullWidth" aria-label="Agenda" sx={{ flex: 1 }}>
              <Tab value="today" label="Hoje" id="tab-today" aria-controls="schedule-panel" />
              <Tab value="month" label="Mês" id="tab-month" aria-controls="schedule-panel" />
            </Tabs>
            <IconButton aria-label="Lembretes" onClick={() => reminders.show(true)} sx={{ width: 48, height: 48 }}><TuneRounded /></IconButton>
          </Stack>
          {reminder && <Box sx={{ mb: 2 }}>{reminder}</Box>}
          <Stack spacing={2} role="tabpanel" id="schedule-panel" aria-labelledby={`tab-${tab}`}>
            {tab === 'month' && month}
            <DayTasks key={`${tab}-${day}`} day={tab === 'today' ? today : day} openContact={openContact} goBack={tab === 'month' ? goBack : undefined} />
          </Stack>
        </>
      )}
      {reminders.data && <RemindersDialog onClose={reminders.hide} />}
    </>
  );
}

/** Shows the address because this is where a typo is noticed. A note, not an alert: it must not interrupt a screen reader. */
function EmailReminder({ email, onClose }: { email: string; onClose: () => void }) {
  return (
    <Alert severity="info" role="note" sx={{ '& .MuiAlert-message': { flex: 1, minWidth: 0 }, '& .MuiAlert-action': { pt: 0 } }}
      action={<IconButton color="inherit" aria-label="Fechar aviso" onClick={onClose} sx={{ width: 44, height: 44 }}><CloseRounded fontSize="small" /></IconButton>}>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', gap: 1 }}>
        <Box component="span" sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>Confirme seu e-mail: <Box component="strong" sx={{ fontWeight: 600 }}>{email}</Box>. Sem isso, você não consegue recuperar a senha se esquecer.</Box>
        <Button color="inherit" variant="outlined" component={Link} to="/conta" sx={{ minHeight: 44, px: 2, flexShrink: 0 }}>Confirmar</Button>
      </Box>
    </Alert>
  );
}

function DayTasks({ day, openContact, goBack }: { day: string; openContact: OpenHandler; goBack?: () => void }) {
  const { run } = useActions();
  const [creating, setCreating] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: ['schedule', day, day], queryFn: () => api.schedule(day, day) });
  const isToday = day === (data?.today ?? dayjs().format(ISO));
  const tasks = data?.tasks ?? [];
  const groups = isToday ? [
    { title: 'Aniversários', summary: (n: number) => `${n} ${n === 1 ? 'aniversário' : 'aniversários'}`, items: tasks.filter((t) => t.type === 'BIRTHDAY') },
    { title: 'Atrasados', summary: (n: number) => `${n} ${n === 1 ? 'atrasado' : 'atrasados'}`, items: tasks.filter((t) => t.overdueSince) },
    { title: 'Para hoje', summary: (n: number) => `${n} para hoje`, items: tasks.filter((t) => t.type === 'FOLLOW_UP' && !t.overdueSince) },
  ].filter((g) => g.items.length) : [];
  const title = dayjs(day).format('dddd, D [de] MMMM').replace('-feira', '');
  return (
    <Stack component="section" spacing={1.5} aria-label={isToday ? 'Para fazer hoje' : `Para fazer em ${formatDate(day)}`} sx={{ minWidth: 0 }}>
      {isToday ? !!tasks.length && (
        <Typography component="h2" sx={{ fontWeight: 600 }}><span role="status">{groups.map((g) => g.summary(g.items.length)).join(', ')}</span></Typography>
      ) : (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography component="h2" sx={{ fontWeight: 600 }}>{title[0].toUpperCase() + title.slice(1)}{!!tasks.length && `: ${tasks.length} para falar`}</Typography>
          {goBack && <Button onClick={goBack} sx={{ minHeight: 44, flexShrink: 0 }}>Voltar para hoje</Button>}
        </Stack>
      )}
      {error && <LoadError error={error} retry={refetch} />}
      {!data && !error && <Card sx={{ p: 2 }}>{[1, 2, 3].map((n) => <Skeleton key={n} height={110} />)}</Card>}
      {data?.noContacts && (
        <Card sx={{ p: 2.5 }}>
          <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <Typography color="textSecondary">Cadastre sua primeira pessoa ou empresa para montar a agenda.</Typography>
            <Button variant="contained" onClick={() => openContact({ kind: 'people', id: null })}>Nova pessoa</Button>
            <Button variant="outlined" component={Link} to="/importar">Trazer meus clientes</Button>
            <Button loading={creating} onClick={async () => { setCreating(true); await run(api.createSamples); setCreating(false); }}>Ver com cadastros de exemplo</Button>
          </Stack>
        </Card>
      )}
      {data && !data.noContacts && !tasks.length && (
        <Card sx={{ p: 2.5 }}><Typography color="textSecondary">{isToday ? 'Tudo em dia. Nada pendente para hoje.' : 'Nada previsto para este dia.'}</Typography></Card>
      )}
      {data && (isToday ? groups.map((g) => <TaskGroup key={g.title} title={g.title} tasks={g.items} today={data.today} openContact={openContact} />)
        : !!tasks.length && <TaskGroup tasks={tasks} today={data.today} openContact={openContact} />)}
    </Stack>
  );
}

/** Shows a few tasks at a time: a huge list is discouraging and slows the screen down. */
function TaskGroup({ title, tasks, today, openContact }: { title?: string; tasks: Task[]; today: string; openContact: OpenHandler }) {
  const [limit, setLimit] = useState(STEP);
  const remaining = tasks.length - limit;
  return (
    <Box>
      {title && <Typography component="h3" variant="body2" color="textSecondary" sx={{ fontWeight: 500, px: 0.5, pb: 0.5 }}>{title} <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{tasks.length}</Box></Typography>}
      <Card>
        {tasks.slice(0, limit).map((t) => <TaskItem key={keyOf(t)} t={t} today={today} openContact={openContact} />)}
        {remaining > 0 && <Button fullWidth onClick={() => setLimit(limit + STEP)} sx={{ minHeight: 48, borderRadius: 0, borderTop: 1, borderColor: 'divider' }}>Mostrar mais ({remaining === 1 ? 'falta 1' : `faltam ${remaining}`})</Button>}
      </Card>
    </Box>
  );
}

function TaskItem({ t, today, openContact }: { t: Task; today: string; openContact: OpenHandler }) {
  const { talkedToday, congratulate, openReturn } = useActions();
  const kind = kindOf(t);
  const color = colorOf(t);
  const isFollowUp = t.type === 'FOLLOW_UP';
  const Icon = !isFollowUp ? CakeRounded : t.source === 'PERSON' ? PersonRounded : BusinessRounded;
  const [saving, setSaving] = useState(false); // holds the button until the list updates
  async function submit(action: () => Promise<boolean>) {
    setSaving(true);
    await action();
    setSaving(false);
  }
  const overdue = t.overdueSince && overdueText(t.overdueSince, today, t.returnDate);
  // Elsewhere it may be a repetition, which does not bring the real return date.
  const canMove = isFollowUp && (t.date === today || !!t.returnDate);
  const reason = isFollowUp ? overdue || (t.returnDate ? 'Retorno marcado' : `Último contato em ${formatDate(t.lastContact)}`)
    : `${t.age ? `Faz ${t.age} ${t.age === 1 ? 'ano' : 'anos'}` : 'Aniversário'}${t.date === today ? ' hoje' : ''}`;
  const talkTo = isFollowUp && t.contactPerson ? `Falar com ${t.contactPerson}` : '';
  const detail = talkTo || t.company || planOf(t) || STATUS_LABELS[t.status];
  // On phones the three buttons share one line from 360 px up, each as wide as its text needs; narrower, they wrap.
  const buttonSx = { minHeight: 44, px: { xs: 1, sm: 2.5 }, flex: { xs: '1 1 auto', md: 'none' }, whiteSpace: 'nowrap' };
  const secondaryButton = { variant: 'outlined' as const, loading: saving, sx: buttonSx };
  return (
    <Box sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <ButtonBase onClick={() => openContact({ kind, id: t.contactId })} aria-label={`Abrir ficha de ${t.company ?? t.title}. ${isFollowUp ? '' : `${t.title}: `}${reason}. ${detail}`}
        sx={{ width: '100%', gap: 1.5, textAlign: 'left', borderRadius: 2, '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.main' } }}>
        <Avatar sx={(theme) => ({ bgcolor: `color-mix(in srgb, ${theme.vars!.palette[color].main} 14%, transparent)`, color: `${color}.main` })}><Icon /></Avatar>
        <Box sx={{ flex: 1, minWidth: 0, '& .MuiTypography-root': { lineHeight: 1.35 } }}>
          <Typography noWrap sx={{ fontWeight: 600 }}>{t.title}</Typography>
          <Typography noWrap variant="body2" color={overdue ? 'error' : isFollowUp ? 'textSecondary' : 'secondary'} sx={{ fontWeight: overdue || !isFollowUp ? 600 : undefined }}>{reason}</Typography>
          <Typography noWrap variant="body2" color="textSecondary">{detail}</Typography>
        </Box>
        <ChevronRightRounded color="action" />
      </ButtonBase>
      {/* Outside the button: its label would hide this from screen readers. */}
      {t.lastConversation && (
        <Typography variant="body2" sx={{
          mt: 0.5, pl: 6.5, overflowWrap: 'anywhere', overflow: 'hidden',
          display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2,
        }}>{formatDate(t.lastConversation.talkedOn)}: {t.lastConversation.text}</Typography>
      )}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1, pl: { md: 6.5 } }}>
        <CallButton appearance="button" phones={t.phones} name={t.company ?? t.title} detail={talkTo} />
        {isFollowUp && <Button {...secondaryButton} startIcon={<CheckRounded />} aria-label={`Falei hoje com ${t.title}`}
          onClick={() => submit(() => talkedToday(kind, t.contactId, t.title))}>Falei hoje</Button>}
        {canMove && <Button variant="outlined" disabled={saving} sx={buttonSx} startIcon={<EventRounded />} aria-label={`Adiar ${t.title}`}
          onClick={() => openReturn({ kind, id: t.contactId, name: t.title, returnDate: t.returnDate })}>Adiar</Button>}
        {!isFollowUp && t.date === today && <Button {...secondaryButton} color="secondary" startIcon={<CakeRounded />} aria-label={`Dei parabéns para ${t.title}`}
          onClick={() => submit(() => congratulate(kind, t.contactId, t.title))}>Dei parabéns</Button>}
      </Stack>
    </Box>
  );
}

function MonthCalendar({ month, changeMonth, day, choose }: { month: dayjs.Dayjs; changeMonth: (m: dayjs.Dayjs) => void; day: string; choose: (d: string) => void }) {
  const from = month.format(ISO);
  const to = month.endOf('month').format(ISO);
  const { data, error, refetch } = useQuery({ queryKey: ['schedule', from, to], queryFn: () => api.schedule(from, to), placeholderData: keepPreviousData });
  const byDay = Map.groupBy(data?.tasks ?? [], (t) => t.date);
  const days = Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1).format(ISO));
  return (
    <Card sx={{ p: 2.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6" component="h2" sx={{ '&::first-letter': { textTransform: 'uppercase' } }}>{month.format('MMMM [de] YYYY')}</Typography>
        <Box>
          <IconButton aria-label="Mês anterior" onClick={() => changeMonth(month.subtract(1, 'month'))}><ChevronLeftRounded /></IconButton>
          <IconButton aria-label="Próximo mês" onClick={() => changeMonth(month.add(1, 'month'))}><ChevronRightRounded /></IconButton>
        </Box>
      </Stack>
      {error && <LoadError error={error} retry={refetch} />}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.5 }}>
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((s) => (
          <Typography key={s} variant="caption" color="textSecondary" sx={{ textAlign: 'center', pb: 0.5 }}>{s}</Typography>
        ))}
        {days.map((d, i) => {
          const tasks = byDay.get(d) ?? [];
          const isToday = d === data?.today;
          return (
            <ButtonBase key={d} onClick={() => choose(d)} aria-pressed={d === day} aria-label={`${formatDate(d)}, ${tasks.length} tarefa(s)`}
              sx={{
                gridColumnStart: i === 0 ? month.day() + 1 : undefined, minHeight: { xs: 54, sm: 92 }, p: 0.5, borderRadius: '10px',
                display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: '3px',
                bgcolor: 'background.default', outline: d === day ? '2px solid' : 'none', outlineColor: 'primary.main',
                '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.main' },
              }}>
              <Typography component="span" variant="body2" sx={{
                alignSelf: { xs: 'center', sm: 'flex-start' }, minWidth: 24, height: 24, lineHeight: '24px', borderRadius: 99, textAlign: 'center',
                ...(isToday && { bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700 }),
              }}>{i + 1}</Typography>
              {tasks.slice(0, 2).map((t) => (
                <Box key={keyOf(t)} component="span" title={t.title} sx={(theme) => ({
                  display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: '3px', px: 0.5, borderRadius: '5px', fontSize: 12, lineHeight: '18px', color: `${colorOf(t)}.main`,
                  bgcolor: `color-mix(in srgb, ${theme.vars!.palette[colorOf(t)].main} 14%, transparent)`,
                })}>
                  {t.type === 'BIRTHDAY' && <CakeRounded sx={{ fontSize: 13 }} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                </Box>
              ))}
              {tasks.length > 2 && <Typography component="span" variant="caption" color="textSecondary" sx={{ display: { xs: 'none', sm: 'block' }, textAlign: 'left', px: 0.5 }}>+{tasks.length - 2}</Typography>}
              {/* Phones only have room for colored dots */}
              <Stack component="span" direction="row" sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', gap: '3px' }}>
                {tasks.slice(0, 4).map((t, n) => <Box key={n} component="span" sx={{ width: 7, height: 7, borderRadius: 9, bgcolor: `${colorOf(t)}.main` }} />)}
              </Stack>
            </ButtonBase>
          );
        })}
      </Box>
      <Stack direction="row" sx={{ gap: 2, mt: 2, flexWrap: 'wrap' }}>
        {([['info', 'Pessoas'], ['warning', 'Empresas'], ['secondary', 'Aniversários']] as const).map(([color, text]) => (
          <Stack key={color} direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: 9, bgcolor: `${color}.main` }} /><Typography variant="caption">{text}</Typography>
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
