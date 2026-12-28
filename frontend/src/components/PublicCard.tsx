import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import type { ReactNode, Ref } from 'react';
import { Logo } from './Logo';

/** Card of the pages outside the shell. With "titleRef", the logo is the title of the page. */
export function PublicCard({ titleRef, children }: { titleRef?: Ref<HTMLElement>; children: ReactNode }) {
  return (
    <Box component="main" sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ p: { xs: 3, sm: 5 }, width: '100%', maxWidth: 440 }}>
        <Box {...(titleRef && { component: 'h1', ref: titleRef, tabIndex: -1 })} sx={{ m: 0, mb: 1.5, display: 'flex', color: '#182d4d', outline: 'none' }}><Logo height={56} /></Box>
        {children}
      </Card>
    </Box>
  );
}
