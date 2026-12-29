import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type Broker } from '../api';
import { focusTitle } from '../components/focusTitle';
import { ForgotPassword } from '../components/ForgotPassword';
import { PrivacyLink } from '../components/PrivacyLink';
import { PublicCard } from '../components/PublicCard';

// An invite link (/#convite=CODE) fills in the code. What comes after # never reaches the server, and it leaves the address right away.
let linkCode = new URLSearchParams(window.location.hash.slice(1)).get('convite') ?? '';
if (linkCode) window.history.replaceState(null, '', window.location.pathname + window.location.search);
// The same link opened in a tab that already shows Lembra does not load the page again by itself.
window.addEventListener('hashchange', () => { if (window.location.hash.startsWith('#convite=')) window.location.reload(); });

/**
 * With "me", the session expired and the user only has to confirm the password. "withoutScreens" then closes what is
 * underneath while another account takes over.
 * With "notice", even empty, someone has just left an account in this tab.
 * With "intro", the login is a step of something else, and this text says why.
 */
export function LoginScreen({ me, notice, intro, withoutScreens }: {
  me?: Broker; notice?: string; intro?: string; withoutScreens?: (swap: () => void) => void;
}) {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [newAccount, setNewAccount] = useState(!me && !!linkCode);
  const [v, setV] = useState({ name: '', email: me?.email ?? '', password: '', inviteCode: linkCode });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const { data: options } = useQuery({ queryKey: ['authOptions'], queryFn: api.authOptions });
  const [inviteRefused, setInviteRefused] = useState(false); // shows the field even if the options did not load
  const needsInvite = options?.inviteRequired || inviteRefused;
  const title = useRef<HTMLElement>(null);
  // In the history, so the phone's Back button returns to the login. "layers" counts the steps over an open contact sheet, for it to close them all. While the options load, trusts what was already open.
  const forgot = !!state?.forgot && options?.emailEnabled !== false;
  const isNewStep = notice !== undefined || !!intro;
  const wasForgot = useRef(false);
  useEffect(() => {
    if (!forgot && (isNewStep || wasForgot.current)) focusTitle(title.current);
    wasForgot.current = forgot;
  }, [isNewStep, forgot]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setFormError('');
    try {
      const broker = await (newAccount
        ? api.register({ name: v.name, email: v.email, password: v.password, ...(needsInvite && { inviteCode: v.inviteCode.trim() }) })
        : api.login({ email: v.email, password: v.password }));
      linkCode = '';
      const otherQueries = { predicate: (q: Query) => q.queryKey[0] !== 'me' };
      const enter = () => {
        if (broker.id !== me?.id) queryClient.removeQueries(otherQueries); // nothing from the previous user stays in memory
        // The open screen, such as the deletion step, was of the other account. The email link stays: it may belong to this one.
        if (me && broker.id !== me.id && pathname !== '/confirmar-email') navigate('/', { replace: true });
        queryClient.setQueryData(['me'], broker);
        void queryClient.invalidateQueries(otherQueries);
      };
      if (me && broker.id !== me.id) {
        // First: closing, the screens must already see another account, to mark their own as gone for good.
        queryClient.setQueryData(['me'], broker);
        withoutScreens!(enter);
      } else enter();
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      setErrors(fields);
      if (fields.inviteCode) setInviteRefused(true);
      if (!Object.keys(fields).length) setFormError(error instanceof Error ? error.message : 'Não foi possível entrar.');
      setSending(false);
    }
  }
  const field = (id: keyof typeof v, label: string, extra: object) => (
    <TextField label={label} name={id} value={v[id]} error={!!errors[id]} helperText={errors[id]}
      onChange={(e) => { setV({ ...v, [id]: e.target.value }); setErrors({ ...errors, [id]: '' }); }} {...extra} />
  );

  if (forgot) return <ForgotPassword email={v.email} setEmail={(email) => { setV({ ...v, email }); setErrors({}); }} onBack={() => navigate(-1)} />;
  return (
    <PublicCard titleRef={title}>
      <Stack component="form" noValidate onSubmit={submit} spacing={2.5}>
        <Typography color="textSecondary">
          {newAccount ? 'Crie sua conta para começar.' : me ? 'Por segurança, entre de novo. O que você estava fazendo continua aqui.' : intro ?? 'Entre para ver com quem falar hoje.'}
        </Typography>
        {formError ? <Alert severity="error">{formError}</Alert> : notice && <Alert severity="info">{notice}</Alert>}
        {newAccount && field('name', 'Seu nome', { autoComplete: 'name' })}
        {field('email', 'E-mail', { type: 'email', autoComplete: 'email',
          ...(newAccount && options?.emailEnabled && !errors.email && { helperText: 'Confira bem: é por ele que você recupera a senha.' }) })}
        {field('password', 'Senha', { type: 'password', autoComplete: newAccount ? 'new-password' : 'current-password',
          ...(newAccount && !errors.password && { helperText: 'Use pelo menos 8 caracteres.' }) })}
        {newAccount && needsInvite && field('inviteCode', 'Código de convite', { autoComplete: 'off',
          slotProps: { htmlInput: { autoCapitalize: 'none', spellCheck: false } },
          ...(!errors.inviteCode && { helperText: 'Peça o código a quem convidou você.' }) })}
        <Stack spacing={1}>
          <Button type="submit" variant="contained" size="large" loading={sending} sx={{ minHeight: 44 }}>{newAccount ? 'Criar conta' : 'Entrar'}</Button>
          {!newAccount && options?.emailEnabled && <Button disabled={sending} sx={{ minHeight: 44 }}
            onClick={() => { setFormError(''); navigate(pathname + search, { state: { ...state, forgot: true, layers: (state?.layers ?? 0) + 1 } }); }}>Esqueci minha senha</Button>}
          {!me && <Button sx={{ minHeight: 44 }} onClick={() => { setNewAccount(!newAccount); setErrors({}); setFormError(''); }}>
            {newAccount ? 'Já tenho conta' : 'Criar uma conta'}
          </Button>}
          <PrivacyLink sx={{ alignSelf: 'center' }} />
        </Stack>
      </Stack>
    </PublicCard>
  );
}
