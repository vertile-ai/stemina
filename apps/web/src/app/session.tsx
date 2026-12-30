// The signed-in person (GET /api/me) and the route guards built on it.
import { skinCatalog, type AcceptInviteResult, type Me, type ProfilePatch, type ProfileView } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { SignedOut, api, signOut } from '../lib/api';
import { redeemRememberedInvite, rememberedInvite } from '../lib/invite';
import { FriendInvitation } from '../screens/profile/FriendInvitation';
import { ErrorState, Loading } from '../ui';
import { applyStoredTheme, setTheme, showSkinArrival } from './theme';

export const meQuery = { queryKey: ['me'], queryFn: () => api<Me>('/api/me'), retry: false, staleTime: 30_000 } as const;

/** The signed-in person, or null when signed out (undefined while loading). */
export function useMe(): Me | null | undefined {
  const q = useQuery(meQuery);
  if (q.error instanceof SignedOut) return null;
  return q.data;
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfilePatch) => api<ProfileView>('/api/profile', { method: 'PATCH', body }),
    onSuccess: async (profile, patch) => {
      if (patch.skin || patch.theme) {
        const me = qc.getQueryData<Me>(meQuery.queryKey);
        const id = profile.skin === 'classic' ? profile.theme : profile.skin;
        const next = skinCatalog(me?.flags?.christmasSkin).choices.find(s => s.id === id);
        if (next) await showSkinArrival(next);
      }
      qc.setQueryData<Me>(meQuery.queryKey, (m) => (m ? { ...m, profile } : m));
      if (patch.skin || patch.theme) return;
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['home'] });
    },
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    await signOut().catch(() => {});
    qc.clear();
    location.assign('/');
  };
}

/** Signed-in only; sends everyone else to /sign-in and back here afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const q = useQuery(meQuery);
  const loc = useLocation();
  const signedIn = !!q.data;
  const skin = q.data?.profile.skin;
  const theme = q.data?.profile.theme;
  const scene = loc.pathname.startsWith('/arena/') ? 'arena-match' : loc.pathname.split('/')[1];
  useLayoutEffect(() => {
    if (skin === 'classic' && (theme === 'dark' || theme === 'light')) setTheme(theme);
  }, [skin, theme]);
  useLayoutEffect(() => {
    if (!skin || skin === 'classic') return;
    const root = document.documentElement;
    root.dataset.skin = skin;
    root.dataset.scene = scene;
    applyStoredTheme();
    return () => {
      delete root.dataset.skin;
      delete root.dataset.scene;
      applyStoredTheme();
    };
  }, [skin, scene]);
  // Resolve the invitation before onboarding can redirect and discard the friend prompt.
  const [code] = useState(rememberedInvite);
  const [invite, setInvite] = useState<AcceptInviteResult | null>();
  useEffect(() => { if (signedIn && code) void redeemRememberedInvite(code).then(setInvite); }, [signedIn, code]);
  if (q.isPending || (signedIn && code && invite === undefined)) return <Loading />;
  if (q.error instanceof SignedOut) return <Navigate to={`/sign-in?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (invite?.friend) return <FriendInvitation friend={invite.friend} onContinue={() => setInvite(null)} />;
  return children;
}

/** Signed in and onboarded; learners who have not finished onboarding go to /onboarding first. */
export function RequireOnboarded({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me === undefined) return <Loading />;
  if (me && !me.profile.onboarded) return <Navigate to="/onboarding" replace />;
  return children;
}
