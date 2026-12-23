import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErroApi, type Corretor } from '../api';
import { Marca } from '../componentes/Marca';

/** Com "eu", a sessão venceu e a pessoa só precisa confirmar a senha. */
export function Entrar({ eu }: { eu?: Corretor }) {
  const consultas = useQueryClient();
  const [novaConta, setNovaConta] = useState(false);
  const [v, setV] = useState({ nome: '', email: eu?.email ?? '', senha: '' });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErroGeral('');
    try {
      const corretor = await (novaConta ? api.cadastrar(v) : api.entrar(v));
      const dados = { predicate: (q: Query) => q.queryKey[0] !== 'eu' };
      if (corretor.id !== eu?.id) consultas.removeQueries(dados); // nada do usuário anterior fica na memória
      consultas.setQueryData(['eu'], corretor);
      void consultas.invalidateQueries(dados);
    } catch (erro) {
      const campos = erro instanceof ErroApi ? erro.campos : {};
      setErros(campos);
      if (!Object.keys(campos).length) setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível entrar.');
      setEnviando(false);
    }
  }
  const campo = (id: keyof typeof v, rotulo: string, extra: object) => (
    <TextField label={rotulo} name={id} value={v[id]} error={!!erros[id]} helperText={erros[id]}
      onChange={(e) => { setV({ ...v, [id]: e.target.value }); setErros({ ...erros, [id]: '' }); }} {...extra} />
  );

  return (
    <Box component="main" sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ p: { xs: 3, sm: 5 }, width: '100%', maxWidth: 440 }}>
        <Stack component="form" noValidate onSubmit={enviar} spacing={2.5}>
          <Box>
            <Box component="h1" sx={{ m: 0, mb: 1.5, display: 'flex', color: '#182d4d' }}><Marca altura={56} /></Box>
            <Typography color="textSecondary">
              {novaConta ? 'Crie sua conta para começar.' : eu ? 'Por segurança, entre de novo. O que você estava fazendo continua aqui.' : 'Entre para ver com quem falar hoje.'}
            </Typography>
          </Box>
          {erroGeral && <Alert severity="error">{erroGeral}</Alert>}
          {novaConta && campo('nome', 'Seu nome', { autoComplete: 'name' })}
          {campo('email', 'E-mail', { type: 'email', autoComplete: 'email' })}
          {campo('senha', 'Senha', { type: 'password', autoComplete: novaConta ? 'new-password' : 'current-password',
            ...(novaConta && !erros.senha && { helperText: 'Use pelo menos 8 caracteres.' }) })}
          <Button type="submit" variant="contained" size="large" loading={enviando}>{novaConta ? 'Criar conta' : 'Entrar'}</Button>
          {!eu && <Button onClick={() => { setNovaConta(!novaConta); setErros({}); setErroGeral(''); }}>
            {novaConta ? 'Já tenho conta' : 'Criar uma conta'}
          </Button>}
        </Stack>
      </Card>
    </Box>
  );
}
