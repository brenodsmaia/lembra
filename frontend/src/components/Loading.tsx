import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';

export const Loading = () => <Box sx={{ display: 'grid', placeItems: 'center', height: '100dvh' }}><CircularProgress aria-label="Carregando" /></Box>;
