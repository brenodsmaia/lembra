import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import type { SystemStyleObject } from '@mui/system';
import visuallyHidden from '@mui/utils/visuallyHidden';

/** In a new tab, so what was being typed is not lost. */
export function PrivacyLink({ sx }: { sx?: SystemStyleObject }) {
  return (
    <Link href="/privacidade" target="_blank" rel="noopener" variant="body2"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, minHeight: 44, ...sx }}>
      Política de privacidade <OpenInNewRounded aria-hidden sx={{ fontSize: 18 }} />
      <Box component="span" sx={visuallyHidden}>(abre em outra aba)</Box>
    </Link>
  );
}
