import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type Broker } from '../api';
import { useFocusError } from '../components/focusError';
import { focusTitle, useTabTitle } from '../components/focusTitle';
import { ForgotPassword } from '../components/ForgotPassword';
import { useLinkSecret } from '../components/linkSecret';
import { LoadError } from '../components/LoadError';
import { Loading } from '../components/Loading';
import { PublicCard } from '../components/PublicCard';

/** Opened by the link of the "forgot my password" email. Public: it works logged out or in any account. */
export function NewPasswordScreen() {
  useTabTitle('Senha nova');
  const link = useLinkSecret();
  // Also brings the protection cookie, without which the first request of a clean browser would be refused.
  const { data: options, error, refetch } = useQuery({ queryKey: ['authOptions'], queryFn: api.authOptions });
  if (!options) return error ? <LoadError error={error} retry={refetch} sx={{ m: 3 }} /> : <Loading />;
  return <NewPassword key={link.id} secret={link.secret} emailEnabled={options.emailEnabled} />;
}

function NewPassword({ secret, emailEnabled }: { secret: string; emailEnabled: boolean }) {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const title = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(form);
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState(''); // to ask for another link
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState('');
  const [saved, setSaved] = useState<{ me: Broker | null }>(); // "me" is whoever is still logged in on this device
  const asking = emailEnabled && !!state?.forgot;
  useEffect(() => { if (!asking) focusTitle(title.current); }, [asking, refused, saved]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setFieldError('');
    setFormError('');
    try {
      await api.resetPassword(secret, password);
      setSaved({ me: await api.me().catch(() => null) });
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      if (fields.token) setRefused(fields.token);
      else {
        if (fields.password) setFieldError(fields.password);
        else setFormError(error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.');
        focusError();
      }
    }
    setSending(false);
  }

  if (asking) return <ForgotPassword email={email} setEmail={setEmail} onBack={() => window.location.assign('/')} />;
  // These load the page again on purpose, so nothing of the earlier login stays in memory.
  const enter = (label: string, main: boolean) => <Button href="/" size={main ? 'large' : 'medium'} variant={main ? 'contained' : 'text'} sx={{ minHeight: 44 }}>{label}</Button>;
  const askAnother = <Button variant="contained" size="large" onClick={() => navigate(pathname, { state: { forgot: true } })} sx={{ minHeight: 44 }}>Pedir outro link</Button>;
  return (
    <PublicCard>
      <Typography ref={title} variant="h5" component="h1" tabIndex={-1} sx={{ outline: 'none', mb: 1.5 }}>{saved ? 'Senha nova salva.' : 'Criar uma senha nova'}</Typography>
      {saved ? (
        <Stack spacing={2.5}>
          <Typography sx={{ overflowWrap: 'anywhere' }}>
            {saved.me ? `Neste aparelho está aberta a conta de ${saved.me.name}. Para entrar na outra, toque em Sair e use a senha nova.` : 'Agora entre com ela.'}
          </Typography>
          {enter(saved.me ? 'Abrir o Lembra' : 'Entrar', true)}
        </Stack>
      ) : refused || !secret ? (
        <Stack spacing={2.5}>
          {refused ? <Alert severity="warning">{refused} Se você recebeu mais de um link, só o mais novo funciona.</Alert>
            : <Alert severity="info" role="note">Abra de novo o link que está no e-mail.</Alert>}
          <Stack spacing={1}>
            {emailEnabled && askAnother}
            {(refused || !emailEnabled) && enter('Entrar', !emailEnabled)}
          </Stack>
        </Stack>
      ) : (
        <Stack component="form" ref={form} noValidate onSubmit={submit} spacing={2.5}>
          <Typography color="textSecondary">Vale para a conta do e-mail em que você recebeu este link.</Typography>
          {formError && <Alert severity="error" tabIndex={-1}>{formError}</Alert>}
          <TextField type="password" autoComplete="new-password" name="password" label="Nova senha" disabled={sending} value={password}
            onChange={(e) => { setPassword(e.target.value); setFieldError(''); }} error={!!fieldError} helperText={fieldError || 'Use pelo menos 8 caracteres.'} />
          <Typography variant="body2" color="textSecondary">Por segurança, todos os aparelhos em que essa conta está aberta vão pedir a senha nova.</Typography>
          <Button type="submit" variant="contained" size="large" loading={sending} sx={{ minHeight: 44 }}>Salvar senha nova</Button>
        </Stack>
      )}
    </PublicCard>
  );
}
