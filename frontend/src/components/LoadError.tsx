import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import type { SxProps } from '@mui/material/styles';

/** Error loading a screen, with a button to try again. */
export function LoadError({ error, retry, sx }: { error: Error; retry: () => unknown; sx?: SxProps }) {
  return <Alert severity="error" sx={sx} action={<Button color="inherit" size="small" onClick={() => retry()}>Tentar de novo</Button>}>{error.message}</Alert>;
}
