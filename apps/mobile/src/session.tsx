// The signed-in person (GET /api/me) under the web app's query keys. The root layout (src/app/_layout.tsx) shows the
// signed-in screens only once `me` has loaded, so inside them useMe() always has a value.
import type { Me, ProfilePatch, ProfileView } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SignedOut, api, signOut } from './auth';

export const meQuery = { queryKey: ['me'], queryFn: () => api<Me>('/api/me'), retry: false, staleTime: 30_000 } as const;

/** The signed-in person, or null when signed out (undefined while loading). For the root layout. */
export function useMeState(): Me | null | undefined {
  const q = useQuery(meQuery);
  if (q.error instanceof SignedOut) return null;
  return q.data;
}

/** The signed-in person. Only for screens behind the root layout's sign-in gate. */
export function useMe(): Me {
  const q = useQuery(meQuery);
  return q.data!;
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfilePatch) => api<ProfileView>('/api/profile', { method: 'PATCH', body }),
    // The theme and skin switch at once; the server's answer (or the old profile, on failure) follows.
    onMutate: (body) => {
      const before = qc.getQueryData<Me>(meQuery.queryKey);
      if ((body.theme || body.skin) && before)
        qc.setQueryData<Me>(meQuery.queryKey, { ...before, profile: { ...before.profile, ...(body.theme && { theme: body.theme }), ...(body.skin && { skin: body.skin }) } });
      return before;
    },
    onError: (_e, _body, before) => { if (before) qc.setQueryData(meQuery.queryKey, before); },
    onSuccess: (profile) => qc.setQueryData<Me>(meQuery.queryKey, (m) => (m ? { ...m, profile } : m)),
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    await signOut().catch(() => {});
    if (router.canDismiss()) router.dismissAll();
    // Drop everyone else's data, then refetch `me` in place: it now throws SignedOut and the root gate shows sign-in.
    // Its old value stays until then, as the mounted screens still read it through useMe(); signing in drops it.
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    await qc.refetchQueries({ queryKey: meQuery.queryKey });
  };
}

/** Any API error that means the session is gone sends the app back to sign-in. */
export function useOnSignedOut() {
  const qc = useQueryClient();
  return (e: unknown) => {
    if (e instanceof SignedOut) void qc.invalidateQueries({ queryKey: meQuery.queryKey });
  };
}
