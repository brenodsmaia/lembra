import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type Broker } from '../api';
import { useFocusError } from '../components/focusError';
import { focusTitle, useTabTitle } from '../components/focusTitle';
import { useLinkSecret } from '../components/linkSecret';
import { LoggedIn } from '../components/LoggedIn';
import { PublicCard } from '../components/PublicCard';

/** Opened by the link of the confirmation email. Needs the login of that account, because a mistyped address belongs to a stranger. */
export function ConfirmEmailScreen() {
  useTabTitle('Confirmar e-mail');
  const { id, secret } = useLinkSecret();
  if (!secret) return (
    <Step title="Confirmar e-mail">
      <Alert severity="info" role="note">Abra de novo o link que está no e-mail.</Alert>
      <Leave />
    </Step>
  );
  return (
    <LoggedIn intro="Entre na sua conta para confirmar o e-mail.">
      {(me) => <ConfirmEmail key={`${id}-${me.id}`} me={me} secret={secret} />}
    </LoggedIn>
  );
}

function ConfirmEmail({ me, secret }: { me: Broker; secret: string }) {
  const { data: options } = useQuery({ queryKey: ['authOptions'], queryFn: api.authOptions });
  const content = useRef<HTMLDivElement>(null);
  const focusError = useFocusError(content);
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  async function confirm() {
    setSending(true);
    setFormError('');
    try {
      await api.confirmEmail(secret);
      setConfirmed(true);
    } catch (error) {
      const token = error instanceof ApiError && error.fields.token;
      if (token) setRefused(token);
      else {
        setFormError(error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.');
        focusError();
      }
    }
    setSending(false);
  }

  if (confirmed) return (
    <Step key="confirmed" title="E-mail confirmado.">
      <Typography>Se você esquecer a senha, o link para criar outra vai para ele.</Typography>
      <Leave />
    </Step>
  );
  if (refused) return (
    <Step key="refused" title="Confirmar e-mail">
      <Alert severity="warning">
        {refused} Se você recebeu mais de um, só o mais novo funciona. Se a conta aberta não é a sua, saia, entre na conta certa e abra o link de novo.
        {options?.emailEnabled && ' Se for a sua, veja em Minha conta se o e-mail já está confirmado ou peça outro link.'}
      </Alert>
      {options?.emailEnabled ? <Leave to="/conta">Ir para Minha conta</Leave> : <Leave />}
    </Step>
  );
  return (
    <Step key="ask" title="Confirmar e-mail">
      <Stack ref={content} spacing={2.5}>
        <Typography color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>
          Conta aberta neste aparelho: <Box component="strong" sx={{ fontWeight: 600, color: 'text.primary' }}>{me.email}</Box>
        </Typography>
        <Typography>Toque no botão para confirmar que este e-mail é seu.</Typography>
        {formError && <Alert severity="error" tabIndex={-1}>{formError}</Alert>}
        <Button variant="contained" size="large" loading={sending} onClick={confirm} sx={{ minHeight: 44 }}>Confirmar e-mail</Button>
      </Stack>
    </Step>
  );
}

/** Takes the focus to its title when it opens, so each step needs its own key. */
function Step({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => focusTitle(heading.current), []);
  return (
    <PublicCard>
      <Typography ref={heading} variant="h5" component="h1" tabIndex={-1} sx={{ outline: 'none', mb: 1.5 }}>{title}</Typography>
      <Stack spacing={2.5}>{children}</Stack>
    </PublicCard>
  );
}

/** Replaces this page in the history: coming Back to a link already used would only confuse. */
const Leave = ({ to = '/', children = 'Abrir o Lembra' }: { to?: string; children?: ReactNode }) => (
  <Button component={Link} to={to} replace variant="contained" size="large" sx={{ minHeight: 44 }}>{children}</Button>
);
