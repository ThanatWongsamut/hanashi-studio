import { useQuery } from '@tanstack/react-query';
import { rendererResponse } from '@hanashi/contracts';
import { api } from '../../lib/api.ts';

export function useRenderer(pair = false) {
  const query = useQuery({
    queryKey: ['renderer', pair],
    queryFn: () => api(pair ? 'renderer?guide=1' : 'renderer', rendererResponse),
    // Studio is on loopback and can inspect its workflow without internet.
    networkMode: 'always',
    retry: false,
  });
  const checked = query.isSuccess && !query.isFetching;
  return {
    ready: checked && query.data.state === 'ready',
    // A response without a flag identifies an older paired renderer. Until
    // there is a response, the workflow is unknown.
    multiReference: checked ? query.data.multiReference === true : undefined,
    state: query.isError ? 'offline' : query.data?.state,
    checking: query.isFetching,
    recheck: () => query.refetch(),
  };
}
