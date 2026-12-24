import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError, type Broker } from '../api';
import { focusTitle } from '../components/focusTitle';
import { Logo } from '../components/Logo';
import { PrivacyLink } from '../components/PrivacyLink';

// An invite link (/#convite=CODE) fills in the code. What comes after # never reaches the server, and it leaves the address right away.
let linkCode = new URLSearchParams(window.location.hash.slice(1)).get('convite') ?? '';
if (linkCode) window.history.replaceState(null, '', window.location.pathname + window.location.search);
// The same link opened in a tab that already shows Lembra does not load the page again by itself.
window.addEventListener('hashchange', () => { if (window.location.hash.startsWith('#convite=')) window.location.reload(); });

/**
 * With "me", the session expired and the user only has to confirm the password.
 * With "notice", even empty, someone has just left an account in this tab.
 */
export function LoginScreen({ me, notice }: { me?: Broker; notice?: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [newAccount, setNewAccount] = useState(!me && !!linkCode);
  const [v, setV] = useState({ name: '', email: me?.email ?? '', password: '', inviteCode: linkCode });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const { data: options } = useQuery({ queryKey: ['authOptions'], queryFn: api.authOptions, enabled: !me });
  const [inviteRefused, setInviteRefused] = useState(false); // shows the field even if the options did not load
  const needsInvite = options?.inviteRequired || inviteRefused;
  const title = useRef<HTMLElement>(null);
  const cameFromAccount = notice !== undefined;
  useEffect(() => { if (cameFromAccount) focusTitle(title.current); }, [cameFromAccount]);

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
      if (broker.id !== me?.id) queryClient.removeQueries(otherQueries); // nothing from the previous user stays in memory
      if (me && broker.id !== me.id) navigate('/', { replace: true }); // the open screen, such as the deletion step, was of the other account
      queryClient.setQueryData(['me'], broker);
      void queryClient.invalidateQueries(otherQueries);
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

  return (
    <Box component="main" sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ p: { xs: 3, sm: 5 }, width: '100%', maxWidth: 440 }}>
        <Stack component="form" noValidate onSubmit={submit} spacing={2.5}>
          <Box>
            <Box component="h1" ref={title} tabIndex={-1} sx={{ m: 0, mb: 1.5, display: 'flex', color: '#182d4d', outline: 'none' }}><Logo height={56} /></Box>
            <Typography color="textSecondary">
              {newAccount ? 'Crie sua conta para começar.' : me ? 'Por segurança, entre de novo. O que você estava fazendo continua aqui.' : 'Entre para ver com quem falar hoje.'}
            </Typography>
          </Box>
          {formError ? <Alert severity="error">{formError}</Alert> : notice && <Alert severity="info">{notice}</Alert>}
          {newAccount && field('name', 'Seu nome', { autoComplete: 'name' })}
          {field('email', 'E-mail', { type: 'email', autoComplete: 'email' })}
          {field('password', 'Senha', { type: 'password', autoComplete: newAccount ? 'new-password' : 'current-password',
            ...(newAccount && !errors.password && { helperText: 'Use pelo menos 8 caracteres.' }) })}
          {newAccount && needsInvite && field('inviteCode', 'Código de convite', { autoComplete: 'off',
            slotProps: { htmlInput: { autoCapitalize: 'none', spellCheck: false } },
            ...(!errors.inviteCode && { helperText: 'Peça o código a quem convidou você.' }) })}
          <Stack spacing={1}>
            <Button type="submit" variant="contained" size="large" loading={sending} sx={{ minHeight: 44 }}>{newAccount ? 'Criar conta' : 'Entrar'}</Button>
            {!me && <Button sx={{ minHeight: 44 }} onClick={() => { setNewAccount(!newAccount); setErrors({}); setFormError(''); }}>
              {newAccount ? 'Já tenho conta' : 'Criar uma conta'}
            </Button>}
            <PrivacyLink sx={{ alignSelf: 'center' }} />
          </Stack>
        </Stack>
      </Card>
    </Box>
  );
}
