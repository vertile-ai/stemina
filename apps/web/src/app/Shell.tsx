// App chrome from the boards: a collapsible sidebar on desktop, a bottom tab bar on phones (≤ 600px), and the fixed
// theme toggle. `FocusShell` is for full-screen flows (onboarding, lesson, practice, match, tutoring requests): no nav, the
// screen draws its own close button.
import { Wordmark } from '../ui/Wordmark';
import { COMPANIONS, can } from '@app/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { CompanionAvatar, Icon, IconButton, ThemeButton, cx } from '../ui';
import { NAV } from './nav';
import { useMe, useSaveProfile, useSignOut } from './session';
import { useTheme } from './theme';

export function AppShell() {
  return (
    <div className="min-h-dvh sm:grid sm:grid-cols-[auto_minmax(0,1fr)]">
      <Sidebar />
      {/* Phone bottom padding (148px) clears the tab bar and the raised theme toggle, so the last card never ends under it. */}
      <main id="main" className="min-w-0 pt-5 pb-37 sm:pt-8 sm:pb-16">
        <div className="app-content">
          <Outlet />
        </div>
      </main>
      <TabBar />
      <ThemeToggle raised />
    </div>
  );
}

/** `raised`: the theme toggle sits 84px up on phones, as on the Onboarding and Tutoring boards. */
export function FocusShell({ children, raised }: { children?: ReactNode; raised?: boolean }) {
  return (
    // Raised: phone bottom padding (84px) so a screen's last button (Arena "Next placement") is not under the toggle.
    <div className={cx('min-h-dvh', raised && 'box-border pb-21 sm:pb-0')}>
      {children ?? <Outlet />}
      <ThemeToggle raised={raised} />
    </div>
  );
}

function SidebarLabel({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return (
    <span className={collapsed
      ? 'pointer-events-none invisible absolute top-1/2 left-full z-10 ml-2 w-max -translate-y-1/2 rounded-8 border border-line bg-surface px-3 py-2 text-14 font-semibold text-ink group-hover:visible group-focus-visible:visible group-[:has(+_:popover-open)]:hidden'
      : 'min-w-0'}>
      {children}
    </span>
  );
}

function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const accountMenu = useRef<HTMLElement>(null);
  const signOut = useSignOut();
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const me = useMe();
  const comp = COMPANIONS.find((c) => c.id === me?.profile.equippedCompanionId);
  // The Companions board shows who you carry under your name; every other board shows the course.
  const carrying = useLocation().pathname.startsWith('/companions') && comp;
  function openAccountPage() {
    accountMenu.current?.hidePopover();
    // A link to the current page keeps its scroll position, even at the bottom of the profile.
    window.scrollTo(0, 0);
  }
  return (
    <aside className={cx('sticky top-0 z-20 hidden h-dvh flex-col gap-6 border-r border-line bg-surface px-3 py-5 sm:flex', collapsed ? 'w-[72px]' : 'w-[232px]')}>
      <div className={cx('flex min-h-10 items-center', collapsed ? 'justify-center' : 'justify-between pl-3')}>
        {!collapsed && <Link to="/home" aria-label="Stemina home"><Wordmark /></Link>}
        <IconButton
          data-track="nav.toggle"
          tone="plain"
          icon={collapsed ? 'chevron_right' : 'chevron_left'}
          label={toggleLabel}
          aria-expanded={!collapsed}
          title={toggleLabel}
          onClick={() => setCollapsed(!collapsed)}
          className="size-10 text-muted hover:bg-selected hover:text-ink"
        />
      </div>
      <nav aria-label="App" className="flex flex-col gap-1">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            data-track={`nav.${n.to.replace(/^\//, "")}`}
            aria-label={n.label}
            className={({ isActive }) =>
              cx('group relative flex min-h-11 items-center gap-3 rounded-12 text-16 font-semibold no-underline', collapsed ? 'justify-center' : 'px-3', isActive ? 'bg-selected text-brand-ink hover:text-brand-ink' : 'text-ink-2 hover:text-ink')
            }
          >
            <Icon name={n.icon} className="text-24" />
            <SidebarLabel collapsed={collapsed}>{n.label}</SidebarLabel>
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-3">
        {can(me?.role, 'tutoring.manage') && (
          <Link to="/tutoring" data-track="nav.tutoring" aria-label="Tutoring requests" className={cx('group relative flex min-h-11 items-center gap-3 rounded-12 text-14 font-semibold text-ink-2 no-underline hover:text-ink', collapsed ? 'justify-center' : 'px-3')}>
            <Icon name="support_agent" className="text-24" />
            <SidebarLabel collapsed={collapsed}>Tutoring requests</SidebarLabel>
          </Link>
        )}
        {me && <>
          <button type="button" popoverTarget="account-menu" data-track="nav.account_menu" aria-label={`Account menu for ${me.user.name}`}
            className={cx('group relative flex cursor-pointer items-center gap-3 rounded-12 bg-selected py-2 text-left text-ink hover:bg-track', collapsed ? 'justify-center' : 'px-3')}>
            {comp ? <CompanionAvatar id={comp.id} size={32} className="shrink-0 rounded-pill bg-inset" /> : <Icon name="person" className="size-8 rounded-pill bg-inset p-1 text-24" />}
            <SidebarLabel collapsed={collapsed}>
              <span className="block truncate text-14 font-semibold">{collapsed ? 'My Profile and settings' : me.user.name}</span>
              {!collapsed && <span className="block truncate text-12 text-muted">{carrying ? `Carrying ${comp.name}` : (me.profile.courseLabel ?? `@${me.profile.handle}`)}</span>}
            </SidebarLabel>
            {!collapsed && <Icon name="unfold_more" className="ml-auto text-20 text-muted" />}
          </button>
          <nav ref={accountMenu} id="account-menu" popover="auto" aria-label="Account"
            className={cx('fixed inset-auto m-0 rounded-16 border border-line bg-surface p-2 text-ink shadow-float', collapsed ? 'bottom-5 left-20 w-56' : 'bottom-21 left-3 w-52')}>
            {collapsed && <div className="mb-1 border-b border-line px-3 py-2">
              <p className="truncate text-14 font-bold">{me.user.name}</p>
              <p className="truncate text-13 text-muted">@{me.profile.handle}</p>
            </div>}
            <NavLink to="/profile" data-track="nav.profile" className={accountRow} onClick={openAccountPage}>
              <Icon name="person" /> My Profile
            </NavLink>
            <NavLink to="/settings" data-track="nav.settings" className={accountRow} onClick={openAccountPage}>
              <Icon name="settings" /> Settings
            </NavLink>
            <NavLink to="/invites" data-track="nav.invites" className={accountRow} onClick={openAccountPage}>
              <Icon name="person_add" /> Invite your friend
            </NavLink>
            <div className="mt-1 border-t border-line pt-1">
              <button type="button" data-track="nav.sign_out" className={accountRow} onClick={signOut}>
                <Icon name="logout" /> Sign out
              </button>
            </div>
          </nav>
        </>}
      </div>
    </aside>
  );
}

const accountRow = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-12 px-3 text-14 font-semibold text-ink no-underline hover:bg-selected hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:font-bold aria-[current=page]:text-brand-ink';

function TabBar() {
  const { pathname } = useLocation(); // Mistakes has no tab: it is reached from Practice, so Practice stays lit
  return (
    <nav aria-label="Tabs" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface px-1 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] sm:hidden">
      {NAV.filter((n) => !('phone' in n)).map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          data-track={`nav.${n.to.replace(/^\//, "")}`}
          className={({ isActive }) => cx('flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-12 font-semibold no-underline', isActive || (n.to === '/practice' && pathname === '/mistakes') ? 'text-brand-ink hover:text-brand-ink' : 'text-muted hover:text-ink')}
        >
          <Icon name={n.icon} className="text-24" />
          {n.short}
        </NavLink>
      ))}
    </nav>
  );
}

/** Phones only: true while the page is scrolling, and for a moment after. */
function usePhoneScrolling() {
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    const phone = matchMedia('(max-width: 600px)');
    let t: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (!phone.matches) return;
      setScrolling(true);
      clearTimeout(t);
      t = setTimeout(() => setScrolling(false), 700);
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => {
      removeEventListener('scroll', onScroll);
      clearTimeout(t);
    };
  }, []);
  return scrolling;
}

export function ThemeToggle({ raised }: { raised?: boolean }) {
  const [theme, setTheme] = useTheme();
  const me = useMe();
  const save = useSaveProfile();
  const next = theme === 'light' ? 'dark' : 'light';
  // On a phone the toggle floats over the right end of list rows (scores, Practise buttons) as they scroll past. It
  // stays where the boards put it, but fades out while the page scrolls and comes back as soon as it stops.
  const scrolling = usePhoneScrolling();
  return (
    <ThemeButton
      data-track="ui.theme_toggle"
      theme={theme}
      disabled={save.isPending}
      onClick={() => me ? save.mutate({ theme: next }) : setTheme(next)}
      className={cx(
        'classic-theme-toggle fixed right-4 z-50 transition-opacity duration-200 motion-reduce:transition-none',
        raised ? 'bottom-21 sm:bottom-4' : 'bottom-4',
        scrolling && 'pointer-events-none opacity-0',
      )}
    />
  );
}
