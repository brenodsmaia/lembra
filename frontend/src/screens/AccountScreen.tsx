import CheckRounded from '@mui/icons-material/CheckRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type Broker } from '../api';
import { useEmailStatus } from '../components/emailStatus';
import { focusTitle } from '../components/focusTitle';
import { useFocusError } from '../components/focusError';
import { PrivacyLink } from '../components/PrivacyLink';
import { useToast } from '../components/Toasts';

type DeletionProps = { me: Broker; unsavedImport: boolean; onDeleted: () => void; onUnsure: (unsure: boolean) => void };

/** The deletion step has its own address (/conta?excluir=1), so the phone's Back button leaves only the step. */
export function AccountScreen(props: DeletionProps) {
  const { me } = props;
  const deleting = new URLSearchParams(useLocation().search).get('excluir') === '1';
  const title = useRef<HTMLHeadingElement>(null);
  const deleteButton = useRef<HTMLAnchorElement>(null);
  const wasDeleting = useRef(false);
  useEffect(() => {
    if (wasDeleting.current && !deleting) deleteButton.current?.focus();
    else focusTitle(title.current);
    wasDeleting.current = deleting;
  }, [deleting]);

  return (
    <Stack spacing={2} sx={{ maxWidth: 640 }}>
      <Typography ref={title} variant="h5" component="h1" tabIndex={-1} sx={{ outline: 'none' }}>{deleting ? 'Excluir minha conta' : 'Minha conta'}</Typography>
      {deleting ? <DeletionStep {...props} /> : (
        <>
          <Card sx={{ p: 2.5 }}>
            <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <Box sx={{ overflowWrap: 'anywhere' }}>
                <Typography sx={{ fontWeight: 600 }}>{me.name}</Typography>
                <Typography color="textSecondary">{me.email}</Typography>
              </Box>
              <EmailStatus email={me.email} />
              <PrivacyLink />
            </Stack>
          </Card>
          <Card sx={{ p: 2.5 }}>
            <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <Typography variant="h6" component="h2">Excluir conta</Typography>
              <Typography color="textSecondary">Apaga sua conta e todos os seus cadastros.</Typography>
              <Button ref={deleteButton} component={Link} to="/conta?excluir=1" state={{ fromScreen: true }}
                variant="outlined" color="error" sx={{ minHeight: 44, px: 2.5 }}>Excluir minha conta</Button>
            </Stack>
          </Card>
        </>
      )}
    </Stack>
  );
}

/** Nothing while the server does not say, or if it does not send emails. */
function EmailStatus({ email }: { email: string }) {
  const status = useEmailStatus();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const focusError = useFocusError(box);
  const answer = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sent) answer.current?.focus(); }, [sent]); // the button that had the focus is gone

  async function resend() {
    setSending(true);
    setError('');
    try {
      await api.resendConfirmation();
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');
      focusError();
    }
    setSending(false);
  }

  if (!status) return null;
  if (status === 'confirmed') return (
    <Stack direction="row" sx={{ gap: 0.75, alignItems: 'flex-start' }}>
      <CheckRounded color="primary" aria-hidden sx={{ fontSize: 20 }} />
      <Typography variant="body2">E-mail confirmado. Se você esquecer a senha, o link para criar outra vai para ele.</Typography>
    </Stack>
  );
  return (
    <Stack ref={box} spacing={1.5} sx={{ alignSelf: 'stretch', overflowWrap: 'anywhere' }}>
      <Typography variant="body2">
        E-mail ainda não confirmado. Sem confirmar, você não consegue recuperar a senha se esquecer.
        {!sent && ' Abra o link que enviamos para ele. Se não chegou, peça outro.'}
      </Typography>
      {error && <Alert severity="error" tabIndex={-1}>{error}</Alert>}
      <div>
        <div role="status">
          {sent && <Typography ref={answer} variant="body2" tabIndex={-1} sx={{ fontWeight: 600, outline: 'none' }}>
            Pronto. O link chega em {email} em alguns minutos e vale por 7 dias. Veja também a caixa de spam.
          </Typography>}
        </div>
        {!sent && <Button variant="outlined" loading={sending} onClick={resend} sx={{ minHeight: 44, px: 2.5 }}>Enviar outro link</Button>}
      </div>
      <Typography variant="body2" color="textSecondary">
        O e-mail está errado? Se a conta é nova, exclua e crie outra com o e-mail certo. Se já tem cadastros, fale com a gente pelo contato da Política de privacidade.
      </Typography>
    </Stack>
  );
}

function DeletionStep({ me, unsavedImport, onDeleted, onUnsure }: DeletionProps) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const emailStatus = useEmailStatus();
  const showToast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(form);
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);

  const cancel = () => (state?.fromScreen ? navigate(-1) : navigate('/conta', { replace: true }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!password) {
      setFieldError('Informe sua senha.');
      focusError();
      return;
    }
    setSending(true);
    try {
      await api.deleteAccount(me.id, password);
      onDeleted();
      showToast('Sua conta e seus cadastros foram excluídos.');
    } catch (error) {
      const { status, message, fields } = error instanceof ApiError ? error : new ApiError(500, 'Algo deu errado. Tente de novo.');
      if (status === 0 || status >= 500) onUnsure(true);
      else if (status === 400 || status === 429) onUnsure(false); // the server knows the account
      if (fields.password) setFieldError(fields.password);
      else setFormError(status === 0 ? 'A conexão caiu e não sabemos se a conta foi excluída. Tente de novo para conferir.' : message);
      setSending(false);
      focusError();
    }
  }

  return (
    <Card component="form" ref={form} noValidate onSubmit={submit} sx={{ p: { xs: 2.5, sm: 4 } }}>
      <Stack spacing={2}>
        <Typography sx={{ overflowWrap: 'anywhere' }}>Conta: {me.email}</Typography>
        <Box>
          <Typography>Serão apagados para sempre:</Typography>
          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
            <li>sua conta: nome, e-mail e senha</li>
            <li>todas as pessoas e empresas que você cadastrou, com telefones, datas e planos</li>
            <li>sua agenda e seus lembretes</li>
          </Box>
        </Box>
        <Typography sx={{ fontWeight: 600 }}>Isso não pode ser desfeito. Nem nós conseguimos devolver seus cadastros depois.</Typography>
        <Typography color="textSecondary">As cópias de segurança ainda guardam esses dados por cerca de 6 semanas. Depois, também são apagadas.</Typography>
        <Typography color="textSecondary">O Lembra ainda não tem como baixar seus cadastros. Se precisar de algum, anote antes de excluir.</Typography>
        {unsavedImport && <Alert severity="warning" role="note">A lista da tela Importar ainda não foi gravada e também será perdida.</Alert>}
        {formError && <Alert severity="error" tabIndex={-1}>{formError}</Alert>}
        <Stack spacing={1}>
          <TextField type="password" autoComplete="current-password" name="password" label="Senha" fullWidth disabled={sending}
            value={password} onChange={(e) => { setPassword(e.target.value); setFieldError(''); }}
            error={!!fieldError} helperText={fieldError || 'Digite sua senha para confirmar.'} />
          {emailStatus && <Typography variant="body2" color="textSecondary">
            {emailStatus === 'confirmed' ? 'Esqueceu a senha? Saia da conta e toque em Esqueci minha senha.'
              : 'Esqueceu a senha? Antes de sair, confirme seu e-mail em Minha conta. Sem isso, não dá para criar outra.'}
          </Typography>}
        </Stack>
        <Stack direction="row" sx={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1 }}>
          <Button disabled={sending} onClick={cancel} sx={{ minHeight: 44 }}>Cancelar</Button>
          <Button type="submit" variant="contained" color="error" loading={sending} sx={{ minHeight: 44 }}>Excluir para sempre</Button>
        </Stack>
      </Stack>
    </Card>
  );
}
