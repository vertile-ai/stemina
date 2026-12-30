// The five tabs from every app board (sidebar on desktop, bottom tab bar on phones). Mistakes is in the sidebar only:
// the phone tab bar has room for five, so phones reach it from Practice and the Dashboard's More card.
export const NAV = [
  { to: '/home', label: 'Home', short: 'Home', icon: 'home' },
  { to: '/learn', label: 'Learn', short: 'Learn', icon: 'school' },
  { to: '/practice', label: 'Practice', short: 'Practice', icon: 'quiz' },
  { to: '/mistakes', label: 'Mistakes', short: 'Mistakes', icon: 'assignment_late', phone: false },
  { to: '/arena', label: 'Arena', short: 'Arena', icon: 'swords' },
  { to: '/companions', label: 'Companions', short: 'Pals', icon: 'pets' },
] as const;
