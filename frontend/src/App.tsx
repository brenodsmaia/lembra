import AccountCircleRounded from '@mui/icons-material/AccountCircleRounded';
import BusinessRounded from '@mui/icons-material/BusinessRounded';
import EventNoteRounded from '@mui/icons-material/EventNoteRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import FileUploadRounded from '@mui/icons-material/FileUploadRounded';
import PeopleRounded from '@mui/icons-material/PeopleRounded';
import AppBar from '@mui/material/AppBar';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, type Broker, type Kind } from './api';
import { OwnToasts, useToast } from './components/Toasts';
import { LoggedIn } from './components/LoggedIn';
import { Logo } from './components/Logo';
import { goBack, useLayer } from './components/layer';
import { AliveContext, NoteContext, ReturnContext, type NoteRequest, type ReturnRequest } from './components/actions';
import { ConversationDialog } from './components/ConversationDialog';
import { ReturnDialog } from './components/ReturnDialog';
import { ContactSheet, type OpenedContact } from './components/ContactSheet';
import { AccountScreen } from './screens/AccountScreen';
import { ConfirmEmailScreen } from './screens/ConfirmEmailScreen';
import { NewPasswordScreen } from './screens/NewPasswordScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { ImportScreen, type Item } from './screens/ImportScreen';
import { ContactListScreen } from './screens/ContactListScreen';

const SCREENS = [
  { route: '/', name: 'Agenda', icon: <EventNoteRounded /> },
  { route: '/pessoas', name: 'Pessoas', icon: <PeopleRounded /> },
  { route: '/empresas', name: 'Empresas', icon: <BusinessRounded /> },
  { route: '/importar', name: 'Importar', icon: <FileUploadRounded /> },
];

export function App() {
  return (
    <Routes>
      {/* Public pages: they open without asking the server who is logged in. */}
      <Route path="/privacidade" element={<PrivacyScreen />} />
      <Route path="/nova-senha" element={<NewPasswordScreen />} />
      {/* Opened by the link in the email, outside the shell. Asks for the login by itself. */}
      <Route path="/confirmar-email" element={<ConfirmEmailScreen />} />
      <Route path="*" element={<PrivateApp />} />
    </Routes>
  );
}

function PrivateApp() {
  const [leaving, setLeaving] = useState<string>(); // set once someone leaves an account in this tab, with what the login should say
  return <LoggedIn notice={leaving}>{(me) => <Shell key={me.id} me={me} onLeave={setLeaving} />}</LoggedIn>;
}

function Shell({ me, onLeave }: { me: Broker; onLeave: (notice: string) => void }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  // The open sheet lives in the address (?contact=people-12), so the phone's Back button closes the sheet, not the site.
  // Right after an account takes over, the router may still hold the address the previous one left: its sheet is not opened.
  const [outdated, setOutdated] = useState(() => (search === window.location.search ? undefined : search));
  if (outdated !== undefined && search !== outdated) setOutdated(undefined); // the router caught up
  const match = /^(people|companies)-(new|\d+)$/.exec(new URLSearchParams(search === outdated ? '' : search).get('contact') ?? '');
  const sheet: OpenedContact | null = match && { kind: match[1] as Kind, id: match[2] === 'new' ? null : Number(match[2]) };
  const openContact = ({ kind, id }: OpenedContact) => navigate(`${pathname}?contact=${kind}-${id ?? 'new'}`, { state: { fromScreen: true } });
  /** Closes the sheet and any dialog over it. Reads the browser's current step, because a save may finish after the Back button. */
  const close = () => {
    if (!new URLSearchParams(window.location.search).has('contact')) return;
    const { fromScreen, layers = 0 } = window.history.state?.usr ?? {};
    const showScreen = () => navigate(pathname, { replace: true });
    if (fromScreen) return goBack(() => navigate(-1 - layers));
    if (!layers) return showScreen();
    goBack(() => {
      window.addEventListener('popstate', showScreen, { once: true });
      navigate(-layers);
    });
  };
  // The note dialog is here because the schedule item that asks for it leaves the screen after "Falei hoje".
  const note = useLayer<NoteRequest>();
  const latestNote = useRef(note); // "Anotar" in a message may be tapped after changing screens: an old show() would not work
  latestNote.current = note;
  const move = useLayer<ReturnRequest>(); // here for the same reason: moved to another day, the item leaves today
  const mounted = useRef(true);
  const isCurrent = useCallback(() => queryClient.getQueryData<Broker | null>(['me'])?.id === me.id, [queryClient, me.id]);
  const left = useRef(false); // these screens were closed for another account, or for none: that is final, even if this one returns
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (!isCurrent()) left.current = true; };
  }, [isCurrent]);
  const openNote = useCallback((request: NoteRequest) => {
    if (mounted.current && !latestNote.current.data) latestNote.current.show(request); // never replaces what is being typed
  }, []);
  // Read from the cache, so it changes the moment another account logs in, before the screen redraws. An expired session keeps it.
  const alive = useCallback(() => !left.current && isCurrent(), [isCurrent]);
  const [items, setItems] = useState<Item[]>([]); // kept here so the list survives switching screens
  const [reminderClosed, setReminderClosed] = useState(false); // until the page is loaded again
  const logout = async () => {
    if (items.length && !window.confirm('A lista da tela Importar ainda não foi gravada e será perdida. Sair mesmo assim?')) return;
    try {
      await api.logout();
    } catch (e) {
      return showToast(e instanceof Error ? e.message : 'Não foi possível sair.');
    }
    // The account is over as soon as the server confirms, whatever happens to the next request.
    onLeave('');
    queryClient.setQueryData(['me'], null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    if (pathname === '/conta') navigate('/', { replace: true }); // the next person must not land on the deletion step
    showToast('Você saiu.'); // replaces a message that may still show a client's name
    // Brings a new protection cookie. They have already left: a failure here has nothing to tell them.
    const current = await api.me().catch(() => null);
    // Kept only if nobody logged in on this screen while waiting.
    if (current && !queryClient.getQueryData(['me'])) queryClient.setQueryData(['me'], current);
  };
  /** The account is gone. Asks the server nothing: any answer other than "logged out" would keep a dead account on screen. */
  const forgetAccount = (notice: string) => {
    onLeave(notice);
    queryClient.setQueryData(['me'], null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    navigate('/', { replace: true });
  };
  const [deletionUnsure, setDeletionUnsure] = useState(false); // the answer got lost, so the account may already be gone
  const maybeGone = deletionUnsure && !!me.expired;
  const sessionEnded = () => forgetAccount('Sua sessão terminou. Se a conta ainda existir, você consegue entrar com e-mail e senha.');
  useEffect(() => {
    // "Log in again" on top of the screen would have no way out if the account no longer exists.
    if (maybeGone) sessionEnded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maybeGone]);
  const onDeletionStep = pathname === '/conta' && new URLSearchParams(search).get('excluir') === '1';
  useEffect(() => { // leaving the step settles the doubt, or a session that expires much later would discard unsaved work
    if (!deletionUnsure || onDeletionStep) return;
    let cancelled = false;
    let timer: number | undefined;
    const ask = () => api.me().then((current) => {
      if (cancelled) return;
      if (!current) sessionEnded();
      else if (current.id === me.id) setDeletionUnsure(false);
      else throw new Error(); // another tab logged in to a different account, which says nothing about this one
    }).catch(() => { if (!cancelled) timer = window.setTimeout(ask, 5000); }); // still in doubt, for example offline
    void ask();
    return () => { cancelled = true; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deletionUnsure, onDeletionStep]);

  // The account left the tab and these screens are about to be replaced: drawn again, they would ask for its data once more.
  if (!isCurrent()) return null;

  return (
    <AliveContext value={alive}><NoteContext value={openNote}><ReturnContext value={move.show}><OwnToasts owner={me.id} alive={alive}>
      <AppBar position="sticky" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <Box sx={{ mr: 3, display: 'flex' }}><Logo height={36} /></Box>
          <Box component="nav" sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5 }}>
            {SCREENS.map((t) => (
              <Button key={t.route} component={Link} to={t.route} startIcon={t.icon} aria-current={pathname === t.route ? 'page' : undefined}
                color="inherit" sx={{ px: 1.5, ...(pathname === t.route && { bgcolor: 'rgba(255, 255, 255, 0.18)' }) }}>{t.name}</Button>
            ))}
          </Box>
          <Typography noWrap sx={{ ml: 'auto', opacity: 0.85, display: { xs: 'none', sm: 'block' } }}>{me.name}</Typography>
          <Tooltip title="Minha conta">
            <IconButton color="inherit" aria-label="Minha conta" component={Link} to="/conta"
              sx={{ width: 44, height: 44, ml: { xs: 'auto', sm: 0 } }}><AccountCircleRounded /></IconButton>
          </Tooltip>
          <Tooltip title="Sair"><IconButton color="inherit" aria-label="Sair" onClick={logout} sx={{ width: 44, height: 44 }}><LogoutRounded /></IconButton></Tooltip>
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth="lg" sx={{ pt: 3, pb: { xs: 12, md: 6 } }}>
        <Routes>
          <Route path="/" element={<ScheduleScreen openContact={openContact} email={me.email}
            reminderClosed={reminderClosed} closeReminder={() => setReminderClosed(true)} />} />
          <Route path="/pessoas" element={<ContactListScreen key="people" kind="people" openContact={openContact} />} />
          <Route path="/empresas" element={<ContactListScreen key="companies" kind="companies" openContact={openContact} />} />
          <Route path="/importar" element={null} />
          <Route path="/conta" element={<AccountScreen me={me} unsavedImport={items.length > 0}
            onDeleted={() => {
              if (!isCurrent()) return; // the answer arrived after another account took the tab
              forgetAccount('');
              showToast('Sua conta e seus cadastros foram excluídos.'); // said here, where it belongs to no account
            }} onUnsure={setDeletionUnsure} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {/* Always mounted: switching screens does not interrupt photo reading or erase what was typed. */}
        <div hidden={pathname !== '/importar'}><ImportScreen items={items} setItems={setItems} visible={pathname === '/importar'} /></div>
      </Container>
      <Paper elevation={3} sx={{ display: { md: 'none' }, position: 'fixed', bottom: 0, insetInline: 0, zIndex: 'appBar', borderRadius: 0 }}>
        <BottomNavigation component="nav" showLabels value={pathname}>
          {SCREENS.map((t) => <BottomNavigationAction key={t.route} component={Link} to={t.route} value={t.route} label={t.name} icon={t.icon}
            aria-current={pathname === t.route ? 'page' : undefined} />)}
        </BottomNavigation>
      </Paper>
      <ContactSheet opened={sheet} onClose={close} onReopen={openContact} loggedOut={!!me.expired} />
      {note.data && <ConversationDialog request={note.data} onClose={note.hide} />}
      {move.data && <ReturnDialog request={move.data} onClose={move.hide} />}
    </OwnToasts></ReturnContext></NoteContext></AliveContext>
  );
}
