import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError, type Broker } from '../api';
import { Logo } from '../components/Logo';

/** With "me", the session expired and the user only has to confirm the password. */
export function LoginScreen({ me }: { me?: Broker }) {
  const queryClient = useQueryClient();
  const [newAccount, setNewAccount] = useState(false);
  const [v, setV] = useState({ name: '', email: me?.email ?? '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setFormError('');
    try {
      const broker = await (newAccount ? api.register(v) : api.login(v));
      const otherQueries = { predicate: (q: Query) => q.queryKey[0] !== 'me' };
      if (broker.id !== me?.id) queryClient.removeQueries(otherQueries); // nothing from the previous user stays in memory
      queryClient.setQueryData(['me'], broker);
      void queryClient.invalidateQueries(otherQueries);
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      setErrors(fields);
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
            <Box component="h1" sx={{ m: 0, mb: 1.5, display: 'flex', color: '#182d4d' }}><Logo height={56} /></Box>
            <Typography color="textSecondary">
              {newAccount ? 'Crie sua conta para começar.' : me ? 'Por segurança, entre de novo. O que você estava fazendo continua aqui.' : 'Entre para ver com quem falar hoje.'}
            </Typography>
          </Box>
          {formError && <Alert severity="error">{formError}</Alert>}
          {newAccount && field('name', 'Seu nome', { autoComplete: 'name' })}
          {field('email', 'E-mail', { type: 'email', autoComplete: 'email' })}
          {field('password', 'Senha', { type: 'password', autoComplete: newAccount ? 'new-password' : 'current-password',
            ...(newAccount && !errors.password && { helperText: 'Use pelo menos 8 caracteres.' }) })}
          <Button type="submit" variant="contained" size="large" loading={sending}>{newAccount ? 'Criar conta' : 'Entrar'}</Button>
          {!me && <Button onClick={() => { setNewAccount(!newAccount); setErrors({}); setFormError(''); }}>
            {newAccount ? 'Já tenho conta' : 'Criar uma conta'}
          </Button>}
        </Stack>
      </Card>
    </Box>
  );
}
