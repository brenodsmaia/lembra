import { useQuery } from '@tanstack/react-query';
import { api } from '../api';

/** Whether the broker's email is confirmed. Undefined while it is not known, or if the server does not send emails: then the screens say nothing. */
export function useEmailStatus() {
  const { data } = useQuery({ queryKey: ['account'], queryFn: api.account });
  return data?.emailEnabled ? (data.emailConfirmed ? 'confirmed' : 'pending') : undefined;
}
