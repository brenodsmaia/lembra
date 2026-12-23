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
import { useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, type Corretor, type Tipo } from './api';
import { useAvisar } from './componentes/Avisos';
import { Falha } from './componentes/Falha';
import { Marca } from './componentes/Marca';
import { Ficha, type Aberto } from './componentes/Ficha';
import { Agenda } from './telas/Agenda';
import { Entrar } from './telas/Entrar';
import { Importar, type Item } from './telas/Importar';
import { Lista } from './telas/Lista';

const TELAS = [
  { rota: '/', nome: 'Agenda', icone: <EventNoteRounded /> },
  { rota: '/pessoas', nome: 'Pessoas', icone: <PeopleRounded /> },
  { rota: '/empresas', nome: 'Empresas', icone: <BusinessRounded /> },
  { rota: '/importar', nome: 'Importar', icone: <FileUploadRounded /> },
];

export function App() {
  const { data: eu, error, refetch } = useQuery({ queryKey: ['eu'], queryFn: api.eu, staleTime: Infinity });
  if (error) return <Falha erro={error} tentar={refetch} sx={{ m: 3 }} />;
  if (eu === undefined) return <Box sx={{ display: 'grid', placeItems: 'center', height: '100dvh' }}><CircularProgress aria-label="Carregando" /></Box>;
  if (!eu) return <Entrar />;
  return (
    <>
      <Painel key={eu.id} eu={eu} />
      {/* Sessão vencida: a entrada abre por cima, e o que estava digitado continua embaixo. */}
      {eu.vencida && <Dialog open fullScreen aria-label="Entrar de novo"><Entrar eu={eu} /></Dialog>}
    </>
  );
}

function Painel({ eu }: { eu: Corretor }) {
  const { pathname, search, state } = useLocation();
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const avisar = useAvisar();
  // A ficha aberta fica no endereço (?ficha=pessoas-12): o botão Voltar do celular fecha a ficha, não o site.
  const achou = /^(pessoas|empresas)-(nova|\d+)$/.exec(new URLSearchParams(search).get('ficha') ?? '');
  const ficha: Aberto | null = achou && { tipo: achou[1] as Tipo, id: achou[2] === 'nova' ? null : Number(achou[2]) };
  const abrir = ({ tipo, id }: Aberto) => navegar(`${pathname}?ficha=${tipo}-${id ?? 'nova'}`, { state: { daTela: true } });
  const fechar = () => (state?.daTela ? navegar(-1) : navegar(pathname, { replace: true }));
  const [itens, setItens] = useState<Item[]>([]); // fica aqui para não perder a lista ao trocar de tela
  const sair = async () => {
    if (itens.length && !window.confirm('A lista da tela Importar ainda não foi gravada e será perdida. Sair mesmo assim?')) return;
    try {
      await api.sair();
      await consultas.fetchQuery({ queryKey: ['eu'], queryFn: api.eu }); // volta ao login e renova o cookie de proteção
      consultas.removeQueries({ predicate: (q) => q.queryKey[0] !== 'eu' });
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Não foi possível sair.');
    }
  };

  return (
    <>
      <AppBar position="sticky" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <Box sx={{ mr: 3, display: 'flex' }}><Marca altura={36} /></Box>
          <Box component="nav" sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5 }}>
            {TELAS.map((t) => (
              <Button key={t.rota} component={Link} to={t.rota} startIcon={t.icone} aria-current={pathname === t.rota ? 'page' : undefined}
                color="inherit" sx={{ px: 1.5, ...(pathname === t.rota && { bgcolor: 'rgba(255, 255, 255, 0.18)' }) }}>{t.nome}</Button>
            ))}
          </Box>
          <Typography noWrap sx={{ ml: 'auto', opacity: 0.85, display: { xs: 'none', sm: 'block' } }}>{eu.nome}</Typography>
          <Tooltip title="Sair"><IconButton color="inherit" aria-label="Sair" onClick={sair} sx={{ ml: { xs: 'auto', sm: 0 } }}><LogoutRounded /></IconButton></Tooltip>
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth="lg" sx={{ pt: 3, pb: { xs: 12, md: 6 } }}>
        <Routes>
          <Route path="/" element={<Agenda abrir={abrir} />} />
          <Route path="/pessoas" element={<Lista key="pessoas" tipo="pessoas" abrir={abrir} />} />
          <Route path="/empresas" element={<Lista key="empresas" tipo="empresas" abrir={abrir} />} />
          <Route path="/importar" element={null} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {/* Fica sempre montada: trocar de tela não interrompe a leitura das fotos nem apaga o que foi digitado. */}
        <div hidden={pathname !== '/importar'}><Importar itens={itens} setItens={setItens} visivel={pathname === '/importar'} /></div>
      </Container>
      <Paper elevation={3} sx={{ display: { md: 'none' }, position: 'fixed', bottom: 0, insetInline: 0, zIndex: 'appBar', borderRadius: 0 }}>
        <BottomNavigation component="nav" showLabels value={pathname}>
          {TELAS.map((t) => <BottomNavigationAction key={t.rota} component={Link} to={t.rota} value={t.rota} label={t.nome} icon={t.icone}
            aria-current={pathname === t.rota ? 'page' : undefined} />)}
        </BottomNavigation>
      </Paper>
      <Ficha aberta={ficha} aoFechar={fechar} />
    </>
  );
}
