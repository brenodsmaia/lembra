import { useInfiniteQuery } from '@tanstack/react-query';
import { api, type Kind } from '../api';

/**
 * The notes of a contact, newest first. One request shared by the list, the last note on top and the sheet's loading.
 * "id" is null on a new contact: nothing is asked for.
 */
export function useConversations(kind: Kind, id: number | null) {
  return useInfiniteQuery({
    queryKey: ['conversations', kind, id],
    queryFn: ({ pageParam }) => api.conversations(kind, id!, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.items.length && pages.reduce((n, p) => n + p.items.length, 0) < last.total ? pages.length : undefined),
    enabled: id !== null,
    gcTime: 0, // like the contact itself: the next sheet never opens with what was there before
    // The form's observers mount after the sheet has already asked: mounting them must not ask again, not even after a failure.
    refetchOnMount: false,
    retryOnMount: false,
  });
}
