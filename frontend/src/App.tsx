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
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, type Broker, type Kind } from './api';
import { useToast } from './components/Toasts';
import { LoadError } from './components/LoadError';
import { Logo } from './components/Logo';
import { goBack } from './components/layer';
import { ContactSheet, type OpenedContact } from './components/ContactSheet';
import { AccountScreen } from './screens/AccountScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { LoginScreen } from './screens/LoginScreen';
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
      <Route path="*" element={<PrivateApp />} />
    </Routes>
  );
}

function PrivateApp() {
  const { data: me, error, refetch } = useQuery({ queryKey: ['me'], queryFn: api.me, staleTime: Infinity });
  const [leaving, setLeaving] = useState<string>(); // set once someone leaves an account in this tab, with what the login should say
  if (error) return <LoadError error={error} retry={refetch} sx={{ m: 3 }} />;
  if (me === undefined) return <Box sx={{ display: 'grid', placeItems: 'center', height: '100dvh' }}><CircularProgress aria-label="Carregando" /></Box>;
  if (!me) return <LoginScreen notice={leaving} />;
  return (
    <>
      <Shell key={me.id} me={me} onLeave={setLeaving} />
      {/* Expired session: the login opens on top, and whatever was being typed stays underneath. */}
      {me.expired && <Dialog open fullScreen aria-label="Entrar de novo"><LoginScreen me={me} /></Dialog>}
    </>
  );
}

function Shell({ me, onLeave }: { me: Broker; onLeave: (notice: string) => void }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  // The open sheet lives in the address (?contact=people-12), so the phone's Back button closes the sheet, not the site.
  const match = /^(people|companies)-(new|\d+)$/.exec(new URLSearchParams(search).get('contact') ?? '');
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
  const [items, setItems] = useState<Item[]>([]); // kept here so the list survives switching screens
  const logout = async () => {
    if (items.length && !window.confirm('A lista da tela Importar ainda não foi gravada e será perdida. Sair mesmo assim?')) return;
    try {
      await api.logout();
      onLeave('');
      await queryClient.fetchQuery({ queryKey: ['me'], queryFn: api.me }); // back to login, with a new protection cookie
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      if (pathname === '/conta') navigate('/', { replace: true }); // the next person must not land on the deletion step
      showToast('Você saiu.'); // replaces a message that may still show a client's name
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Não foi possível sair.');
    }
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

  return (
    <>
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
          <Route path="/" element={<ScheduleScreen openContact={openContact} />} />
          <Route path="/pessoas" element={<ContactListScreen key="people" kind="people" openContact={openContact} />} />
          <Route path="/empresas" element={<ContactListScreen key="companies" kind="companies" openContact={openContact} />} />
          <Route path="/importar" element={null} />
          <Route path="/conta" element={<AccountScreen me={me} unsavedImport={items.length > 0}
            onDeleted={() => forgetAccount('')} onUnsure={setDeletionUnsure} />} />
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
    </>
  );
}
