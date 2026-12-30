// Every screen and where it lives. Owned by the foundation; a workstream adds its routes here in one small edit
// (see docs/build-plan.md for who owns which screen). Screens load lazily so each tab is its own chunk.
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router';
import { Loading } from '../ui';
import { AppShell, FocusShell } from './Shell';
import { RequireAuth, RequireOnboarded } from './session';

const page = (load: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(load);
  return (
    <Suspense fallback={<Loading />}>
      <C />
    </Suspense>
  );
};
const authed = (el: ReactNode) => <RequireAuth>{el}</RequireAuth>;
const learner = (el: ReactNode) => (
  <RequireAuth>
    <RequireOnboarded>{el}</RequireOnboarded>
  </RequireAuth>
);
// The landing site and invite links still open /sign-up; there is one sign-in page, so keep their query string.
function SignUpRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/sign-in${search}`} replace />;
}

export const router = createBrowserRouter([
  // Public
  // No marketing page here (that is stemina.com.au): signed out → /sign-in, not set up → /onboarding, else /home.
  { path: '/', element: learner(<Navigate to="/home" replace />) },
  { path: '/privacy', element: page(() => import('../screens/main/Privacy')) }, // A · footer link
  { path: '/sign-in', element: <FocusShell>{page(() => import('../screens/auth/Auth'))}</FocusShell> },
  { path: '/sign-up', element: <SignUpRedirect /> },
  { path: '/verify-email', element: <FocusShell>{page(() => import('../screens/auth/VerifyEmail'))}</FocusShell> },
  { path: '/reset-password', element: <FocusShell>{page(() => import('../screens/auth/ResetPassword'))}</FocusShell> },

  // Full-screen flows (no nav)
  // Classes' "Practise on Play": links the Classes student account, signing in first (screens/auth/LinkClasses.tsx).
  { path: '/link/classes', element: <FocusShell>{page(() => import('../screens/auth/LinkClasses'))}</FocusShell> },
  { path: '/onboarding', element: authed(<FocusShell raised>{page(() => import('../screens/onboarding/Onboarding'))}</FocusShell>) }, // A · Onboarding
  { path: '/lesson/:lessonId', element: learner(<FocusShell>{page(() => import('../screens/learn/Lesson'))}</FocusShell>) }, // B · Lesson
  { path: '/mina', lazy: async () => {
    const { default: AskMina } = await import('../screens/mina/AskMina');
    return { element: learner(<FocusShell><AskMina /></FocusShell>) };
  } }, // Ask Mina, the tutor chat
  { path: '/practice/:sessionId', element: learner(<FocusShell>{page(() => import('../screens/practice/Session'))}</FocusShell>) }, // C · Practice
  { path: '/arena/queue', element: learner(<FocusShell raised>{page(() => import('../screens/arena/Queue'))}</FocusShell>) }, // D · Arena queue
  { path: '/arena/match/:matchId', element: learner(<FocusShell raised>{page(() => import('../screens/arena/Match'))}</FocusShell>) }, // D · Arena match flow
  { path: '/assessments/:id?', element: authed(<FocusShell>{page(() => import('../screens/assessments/Assessments'))}</FocusShell>) },
  { path: '/tutoring', element: authed(<FocusShell raised>{page(() => import('../screens/tutoring/Tutoring'))}</FocusShell>) }, // A · Tutoring requests (staff with tutoring.manage; anyone else is sent to /home by the screen)

  // App tabs (sidebar / tab bar)
  {
    element: learner(<AppShell />),
    children: [
      { path: '/home', element: page(() => import('../screens/home/Dashboard')) }, // A · Dashboard
      { path: '/learn', element: page(() => import('../screens/learn/Mastery')) }, // B · Mastery
      { path: '/learn/:courseId', element: page(() => import('../screens/learn/Mastery')) },
      { path: '/practice', element: page(() => import('../screens/practice/Start')) }, // C · Practice launcher
      { path: '/mistakes', element: page(() => import('../screens/practice/Mistakes')) }, // C · Mistakes (wrong answers from practice, Arena, Ask Mina)
      { path: '/arena', element: page(() => import('../screens/arena/Arena')) }, // D · Arena lobby
      { path: '/companions', element: page(() => import('../screens/companions/Companions')) }, // D · Companions
      { path: '/profile', element: page(() => import('../screens/profile/Profile')) },
      { path: '/settings', element: page(() => import('../screens/profile/Settings')) },
      { path: '/invites', element: page(() => import('../screens/profile/Invites')) }, // Invite feature
    ],
  },
  // Development only: the render audit (scripts/render-audit.mjs). Not in production builds.
  ...(import.meta.env.DEV ? [{ path: '/dev/render', element: learner(page(() => import('../screens/dev/RenderAudit'))) }] : []),
  { path: '*', element: <Navigate to="/" replace /> },
]);
