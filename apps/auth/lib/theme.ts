// The look of the hosted pages, picked by the client_id of the page's OAuth query. Clients not listed here get the
// plain Vertile look. Styles: app/theme-*.css, scoped under [data-theme=...]; chrome: app/shell.tsx.
// Stemina Classes has one client per look (students, teachers, parents): the oauth-provider plugin drops unknown authorize
// parameters from the signed query, so the look cannot ride on an extra parameter.

export type Theme = 'vertile' | 'macey-patient' | 'macey-clinic' | 'stemina' | 'stemina-classes-student' | 'stemina-classes-teacher' | 'stemina-classes-parent';

const THEMES: Record<string, Theme> = {
  'macey-patient': 'macey-patient',
  'macey-clinic': 'macey-clinic',
  'stemina-web': 'stemina',
  'stemina-mobile': 'stemina',
  'stemina-classes-student': 'stemina-classes-student',
  'stemina-classes-parent': 'stemina-classes-parent',
  'stemina-classes-teacher': 'stemina-classes-teacher',
};

const BRANDS: Record<Theme, string> = {
  vertile: 'Vertile',
  'macey-patient': 'Macey',
  'macey-clinic': 'Macey',
  stemina: 'Stemina',
  'stemina-classes-student': 'Stemina Classes',
  'stemina-classes-parent': 'Stemina Classes',
  'stemina-classes-teacher': 'Stemina Classes',
};

export const themeFor = (clientId: string | null | undefined): Theme => (clientId && THEMES[clientId]) || 'vertile';

/** True for the Stemina Classes hosted pages. */
export const isClasses = (theme: Theme) => theme.startsWith('stemina-classes-');

/** The sub line under the Classes sign-in and sign-up headings. */
export const classesAudience = (theme: Theme) => (theme === 'stemina-classes-parent' ? 'For parents and carers' : theme === 'stemina-classes-teacher' ? 'For teachers' : 'For students');

/** Tab title, e.g. `Sign in · Macey` for a Macey client, `Sign in · Vertile` otherwise. */
export const pageTitle = (clientId: string | null | undefined, label: string) => `${label} · ${BRANDS[themeFor(clientId)]}`;
