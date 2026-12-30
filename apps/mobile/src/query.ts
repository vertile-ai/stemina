// The app's one query client, in its own module so Fast Refresh of a screen or the root layout does not replace it
// (and empty the cache under screens that expect `me`).
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } });
