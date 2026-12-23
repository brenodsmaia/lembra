import Autocomplete from '@mui/material/Autocomplete';
import TextField, { type TextFieldProps } from '@mui/material/TextField';

type Props = Omit<TextFieldProps, 'onChange' | 'value'> & { value: string; opcoes?: string[]; aoMudar: (texto: string) => void };

/** Campo de texto. Com "opcoes", sugere enquanto a pessoa digita, mas aceita qualquer outro valor. */
export function CampoTexto({ opcoes, value, aoMudar, ...campo }: Props) {
  if (!opcoes) return <TextField {...campo} value={value} onChange={(e) => aoMudar(e.target.value)} />;
  return (
    <Autocomplete
      freeSolo options={opcoes} value={value} inputValue={value} onInputChange={(_, texto) => aoMudar(texto)}
      renderInput={(p) => <TextField {...p} {...campo} />}
    />
  );
}
