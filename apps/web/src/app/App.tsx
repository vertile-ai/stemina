import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { SignedOut } from '../lib/api';
import { LevelUp } from './LevelUp';
import { router } from './routes';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (n, e) => !(e instanceof SignedOut) && n < 2, refetchOnWindowFocus: false },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <LevelUp />
    </QueryClientProvider>
  );
}
