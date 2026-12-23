import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { Linha } from '../api';
import { CADASTROS, SITUACOES } from '../cadastros';
import { CampoTexto } from './CampoTexto';
import { dataCompleta } from '../formatos';

export const linhaVazia = (tipo: Linha['tipo'] = 'PESSOA'): Linha => ({
  tipo, situacao: 'POTENCIAL', nome: '', telefone: '', telefone2: '', cnpj: '', telefoneDecisor: '', telefoneRh: '', telefoneContato: '',
  responsavel: '', nascimento: '', dataPlano: '', ultimoContato: '', operadora: '', plano: '',
});

type Props = { linha: Linha; erros: Record<string, string>; aoMudar: (l: Linha) => void };

/** Campos de uma linha da importação, usados na conferência e na digitação rápida. */
export function CamposLinha({ linha, erros, aoMudar }: Props) {
  const mudar = (campo: string, valor: string) => aoMudar({ ...linha, [campo]: valor });
  const campos = CADASTROS[linha.tipo === 'PESSOA' ? 'pessoas' : 'empresas'].campos
    .map((c) => ({ ...c, id: (c.id === 'nomeFantasia' ? 'nome' : c.id) as keyof Linha }));
  const data = (id: 'dataPlano' | 'ultimoContato', rotulo: string, dica?: string) => (
    <TextField size="small" label={rotulo} value={linha[id]} placeholder="dd/mm/aaaa" error={!!erros[id]} helperText={erros[id] ?? dica}
      onChange={(e) => mudar(id, dataCompleta(e.target.value))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
  );
  return (
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
      <TextField select size="small" label="Tipo" value={linha.tipo} onChange={(e) => mudar('tipo', e.target.value)}>
        <MenuItem value="PESSOA">Pessoa</MenuItem><MenuItem value="EMPRESA">Empresa</MenuItem>
      </TextField>
      {campos.map((c) => (
        <CampoTexto key={c.id} opcoes={c.opcoes} size="small" name={c.id} label={c.rotulo} required={c.obrigatorio} placeholder={c.dica} type={c.telefone ? 'tel' : 'text'}
          {...(c.soNumeros && { slotProps: { htmlInput: { inputMode: 'numeric' } } })}
          value={linha[c.id]} error={!!erros[c.id]} helperText={erros[c.id] ?? c.ajuda}
          aoMudar={(t) => mudar(c.id, c.formato ? c.formato(t) : t)} />
      ))}
      <TextField select size="small" label="Situação" value={linha.situacao} onChange={(e) => mudar('situacao', e.target.value)}>
        {Object.entries(SITUACOES).map(([v, r]) => <MenuItem key={v} value={v}>{r}</MenuItem>)}
      </TextField>
      {linha.situacao === 'CLIENTE' && data('dataPlano', 'Data de geração do plano')}
      {data('ultimoContato', 'Último contato', linha.situacao === 'CLIENTE' ? 'Se ficar vazio, vale a data do plano.' : 'Se ficar vazio, vale hoje.')}
    </Box>
  );
}
