import Autocomplete from '@mui/material/Autocomplete';
import TextField, { type TextFieldProps } from '@mui/material/TextField';

type Props = Omit<TextFieldProps, 'onChange' | 'value'> & { value: string; options?: string[]; onChange: (text: string) => void };

/** Text field. With "options" it suggests while typing, but accepts any other value. */
export function TextInput({ options, value, onChange, ...field }: Props) {
  if (!options) return <TextField {...field} value={value} onChange={(e) => onChange(e.target.value)} />;
  return (
    <Autocomplete
      freeSolo options={options} value={value} inputValue={value} onInputChange={(_, text) => onChange(text)}
      renderInput={(p) => <TextField {...p} {...field} />}
    />
  );
}
