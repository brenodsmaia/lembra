import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useFocusError } from './focusError';
import { focusTitle } from './focusTitle';
import { PrivacyLink } from './PrivacyLink';
import { PublicCard } from './PublicCard';

type Props = { email: string; setEmail: (email: string) => void; onBack: () => void };

/** Asks for a link to create a new password. The answer never says whether the account exists. */
export function ForgotPassword({ email, setEmail, onBack }: Props) {
  const title = useRef<HTMLElement>(null);
  const answer = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(form);
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => focusTitle(sent ? answer.current : title.current), [sent]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setFieldError('');
    setFormError('');
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      if (fields.email) setFieldError(fields.email);
      else setFormError(error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.');
      focusError();
    }
    setSending(false);
  }

  return (
    <PublicCard titleRef={title}>
      {sent ? (
        <Stack spacing={2.5}>
          <Stack spacing={1.5} sx={{ overflowWrap: 'anywhere' }}>
            <Typography ref={answer} variant="h6" component="h2" tabIndex={-1} sx={{ outline: 'none' }}>Confira seu e-mail</Typography>
            <Typography>
              Se existir uma conta com <Box component="strong" sx={{ fontWeight: 600 }}>{email}</Box> e esse e-mail já tiver sido confirmado, o link chega em alguns minutos. Ele vale por 1 hora.
            </Typography>
            <Typography variant="body2" color="textSecondary">Não chegou? Veja a caixa de spam e confira se o e-mail está certo.</Typography>
            <Typography variant="body2" color="textSecondary">
              Se você nunca confirmou o e-mail, fale com a gente pelo contato da <Link href="/privacidade" target="_blank" rel="noopener">Política de privacidade<Box component="span" sx={visuallyHidden}> (abre em outra aba)</Box></Link>.
            </Typography>
          </Stack>
          <Stack spacing={1}>
            <Button variant="contained" size="large" onClick={onBack} sx={{ minHeight: 44 }}>Voltar para entrar</Button>
            <Button onClick={() => setSent(false)} sx={{ minHeight: 44 }}>Tentar de novo</Button>
            <PrivacyLink sx={{ alignSelf: 'center' }} />
          </Stack>
        </Stack>
      ) : (
        <Stack component="form" ref={form} noValidate onSubmit={submit} spacing={2.5}>
          <Typography color="textSecondary">Digite o e-mail da sua conta. Vamos enviar um link para você criar uma senha nova.</Typography>
          {formError && <Alert severity="error" tabIndex={-1}>{formError}</Alert>}
          <TextField type="email" autoComplete="email" name="email" label="E-mail" disabled={sending} value={email}
            onChange={(e) => { setEmail(e.target.value); setFieldError(''); }} error={!!fieldError} helperText={fieldError} />
          <Stack spacing={1}>
            <Button type="submit" variant="contained" size="large" loading={sending} sx={{ minHeight: 44 }}>Enviar link</Button>
            <Button disabled={sending} onClick={onBack} sx={{ minHeight: 44 }}>Voltar para entrar</Button>
            <PrivacyLink sx={{ alignSelf: 'center' }} />
          </Stack>
        </Stack>
      )}
    </PublicCard>
  );
}
