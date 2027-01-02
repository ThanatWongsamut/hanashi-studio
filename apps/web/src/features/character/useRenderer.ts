import { useQuery } from '@tanstack/react-query';
import { rendererResponse } from '@hanashi/contracts';
import { api } from '../../lib/api.ts';

export function useRenderer(pair = false) {
  const query = useQuery({
    queryKey: ['renderer', pair],
    queryFn: () => api(pair ? 'renderer?guide=1' : 'renderer', rendererResponse),
    retry: false,
  });
  return {
    ready: query.data?.state === 'ready' && !query.isFetching,
    multiReference: query.data?.multiReference === true,
    state: query.isError ? 'offline' : query.data?.state,
    checking: query.isFetching,
    recheck: () => query.refetch(),
  };
}
