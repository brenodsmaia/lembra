import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useEffect, useRef } from 'react';
import { focusTitle } from '../components/focusTitle';
import { Logo } from '../components/Logo';
import { POLICY } from '../policy';

const DRAFT_NOTICE = 'Este texto é um rascunho e ainda vai passar por revisão jurídica. Os trechos marcados com PREENCHER serão completados antes do uso com clientes reais.';

/** Public page, so it cannot depend on the server or on being logged in. */
export function PrivacyScreen() {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const previous = document.title;
    document.title = 'Política de privacidade | Lembra';
    focusTitle(title.current);
    return () => { document.title = previous; };
  }, []);

  return (
    <>
      <AppBar position="static" elevation={0}>
        <Toolbar sx={{ gap: 1, justifyContent: 'space-between' }}>
          <Logo height={36} />
          {/* Loads the page again on purpose: coming Back here then warns about unsaved work, as closing the tab does. */}
          <Button color="inherit" href="/" sx={{ minHeight: 44 }}>Ir para o Lembra</Button>
        </Toolbar>
      </AppBar>
      <Box component="main" sx={{ px: 2, pt: 3, pb: 6 }}>
        <Card component="article" sx={{ p: { xs: 2.5, sm: 5 }, maxWidth: 680, mx: 'auto', overflowWrap: 'anywhere' }}>
          <Typography ref={title} variant="h5" component="h1" tabIndex={-1} sx={{ outline: 'none' }}>Política de privacidade</Typography>
          {POLICY.includes('[PREENCHER') && <Alert severity="info" role="note" sx={{ mt: 2 }}>{DRAFT_NOTICE}</Alert>}
          {POLICY.trim().split('\n\n').map((block) => <Block key={block} text={block} />)}
        </Card>
      </Box>
    </>
  );
}

function Block({ text }: { text: string }) {
  if (text.startsWith('### ')) return <Typography component="h3" sx={{ mt: 2.5, fontWeight: 600 }}>{text.slice(4)}</Typography>;
  if (text.startsWith('## ')) return <Typography variant="h6" component="h2" sx={{ mt: 4 }}>{text.slice(3)}</Typography>;
  if (text.startsWith('- ')) return (
    <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5 }}>
      {text.split('\n').map((item) => <Typography key={item} component="li" sx={{ lineHeight: 1.65, mt: 0.75 }}><Inline text={item.slice(2)} /></Typography>)}
    </Box>
  );
  return <Typography sx={{ lineHeight: 1.65, mt: 1.5 }}><Inline text={text} /></Typography>;
}

/** Highlights the **bold** parts and the gaps still to fill in. */
function Inline({ text }: { text: string }) {
  return text.split(/(\*\*.+?\*\*|\[PREENCHER.*?\])/).map((part, n) => {
    if (part.startsWith('**')) return <Box key={n} component="strong" sx={{ fontWeight: 600 }}>{part.slice(2, -2)}</Box>;
    if (part.startsWith('[PREENCHER')) return (
      <Box key={n} component="mark" sx={(theme) => ({
        color: 'warning.main', bgcolor: `color-mix(in srgb, ${theme.vars!.palette.warning.main} 14%, transparent)`,
        px: 0.25, borderRadius: 0.5, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone',
      })}>{part}</Box>
    );
    return part;
  });
}
