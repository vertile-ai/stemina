// Every page's <head>: title, description, canonical URL, Open Graph and Twitter tags, JSON-LD. One source for both the
// build (scripts/prerender.ts writes headTags() into each page's HTML) and the browser (applyHead() on load and on
// client-side navigation). Description wording lives here; keep each at 160 characters or fewer.
import type { LessonDef, PublicArea, PublicTopic } from '@app/content';
import { QUESTIONS } from './faq';
import { australianYears, taughtIn } from './learn/taught';
import { SOURCES_PATH, type StateInfo, type StateKey, calculatorLabel, stateForPath } from './states';

// Titles put the words people search for first and the site name last: a search result cuts a title at about 60 characters.

export const SITE = 'https://stemina.com.au';
const SITE_NAME = 'STEMina';
const IMAGE = `${SITE}/logo.png`;
const MAX = 160;

export type Head = {
  title: string;
  description: string;
  /** Canonical path, e.g. "/tools/topics" or "/terms/". */
  path: string;
  type: 'website' | 'article';
  jsonLd: object[];
};

/** A title in <Sym> notation as plain text: "Calculating K_c" → "Calculating Kc". */
export const plainTitle = (s: string) => s.replace(/[_^](?:\{([^}]*)\}|\(([^)]*)\))/g, '$1$2').replace(/[_^]/g, '');

/** Cut text to `max` characters at a word boundary, ending with an ellipsis. */
const clip = (text: string, max = MAX) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);

export const homeHead = (): Head => ({
  title: 'STEMina | Free STEM Lessons and ATAR Calculators, Years 7 to 12',
  description:
    'Free STEM lessons and practice questions for Years 7 to 12. Learn it, play it, rank up. Plus free ATAR calculators for every state.',
  path: '/',
  type: 'website',
  jsonLd: [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, alternateName: 'Stemina', url: `${SITE}/` },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      alternateName: 'Stemina',
      url: `${SITE}/`,
      logo: IMAGE,
      email: 'hello@stemina.com.au',
    },
  ],
});

// What each calculator asks for and works out, in the page's own terms (App.tsx INTRO, the calculators' result panels).
const ATAR_DOES: Record<StateKey, string> = {
  nsw: "Enter your HSC marks to see your scaled marks and estimate your ATAR from UAC's latest published scaling data.",
  vic: "Enter your study scores to see how each scales and estimate your ATAR from VTAC's latest published scaling data.",
  qld: "Enter your subject results to see how each scales and work out your TEA from QTAC's latest published scaling data.",
  sace: "Enter the scaled scores from your Tertiary Entrance Statement to work out your aggregate and ATAR from SATAC's table.",
  wa: "Enter the scaled scores from your TISC results to work out your TEA and ATAR from TISC's latest published table.",
  tas: "Enter your courses and awards to work out your TE score and ATAR from TASC's latest published conversion data.",
  act: 'Enter the scaled scores from your Tertiary Entrance Statement to work out your aggregate. The ATAR table is not published.',
};

// "ATAR" is in every title because that is the search, including where the page works out a step towards it (QLD, ACT).
const ATAR_TITLE: Record<StateKey, string> = {
  nsw: 'NSW HSC ATAR Calculator',
  vic: 'VIC VCE ATAR Calculator',
  qld: 'QLD QCE ATAR Scaling Calculator',
  sace: 'SACE ATAR Calculator for SA and NT',
  wa: 'WA WACE ATAR Calculator',
  tas: 'TAS TCE ATAR Calculator',
  act: 'ACT ATAR Aggregate Calculator',
};

const PROVIDER = { '@type': 'Organization', name: SITE_NAME, url: `${SITE}/` };

export function atarHead(path: string): Head {
  if (path.replace(/\/$/, '') === SOURCES_PATH) {
    return {
      title: 'How the ATAR Calculators Work: Sources and Questions | STEMina',
      description:
        'Where the STEMina ATAR calculators get their numbers: what each state publishes, the official tables used, and answers to common questions.',
      path: SOURCES_PATH,
      type: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: QUESTIONS.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
        },
      ],
    };
  }
  const state: StateInfo = stateForPath(path);
  const description = clip(`Free ${state.region} ${state.certificate} ${calculatorLabel(state)}. ${ATAR_DOES[state.key]}`);
  return {
    title: `${ATAR_TITLE[state.key]} | STEMina`,
    description,
    path: state.path,
    type: 'website',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: ATAR_TITLE[state.key],
        description,
        url: `${SITE}${state.path}`,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Any',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'AUD' },
        provider: PROVIDER,
      },
    ],
  };
}

export const legalHead = (kind: 'terms' | 'privacy' | 'accessibility'): Head => ({
  title: { terms: 'Terms of Use | Stemina', privacy: 'Privacy Policy | Stemina', accessibility: 'Accessibility | Stemina' }[kind],
  description: {
    terms: 'Terms for using Stemina Play, the Classes portal and our public tools, including AI marking and your rights online.',
    privacy: 'What Stemina collects, who can see your information and how to request access, corrections, deletion or a review.',
    accessibility: 'How to report a barrier or request Stemina learning materials in another format.',
  }[kind],
  path: `/${kind}/`,
  type: 'website',
  jsonLd: [],
});

const TITLE_MAX = 65;

/** The first title that fits in a search result, else the shortest. List them longest first, each keeping what searchers look for. */
export const fitTitle = (candidates: string[]) => candidates.find((t) => t.length <= TITLE_MAX) ?? candidates[candidates.length - 1];

/** `from`, `to`: the first and last years of honour roll data. */
export const honourIndexHead = (path: string, from: number, to: number): Head => ({
  title: fitTitle([
    `NSW HSC Results by School: Band 6 Honour Roll ${from}–${to} | ${SITE_NAME}`,
    `NSW HSC Results by School: Band 6 Honour Roll | ${SITE_NAME}`,
  ]),
  description:
    'Band 6 and E4 results for NSW schools, counted from NESA’s published HSC merit lists. See each school by year and by course.',
  path,
  type: 'website',
  jsonLd: [],
});

export const honourSchoolHead = (path: string, school: string, from: number, to: number): Head => ({
  title: fitTitle([
    `${school} HSC Results: Band 6 by Course, ${from}–${to} | ${SITE_NAME}`,
    `${school} HSC Results: Band 6 by Course | ${SITE_NAME}`,
    `${school} HSC Results | ${SITE_NAME}`,
  ]),
  description: clip(
    `Band 6 and E4 results for ${school} by year and by course, ${from} to ${to}, counted from NESA’s published HSC merit lists.`,
  ),
  path,
  type: 'website',
  jsonLd: [],
});

export const libraryHead = (): Head => ({
  title: 'Free STEM Lessons and Practice Questions by Topic · STEMina',
  description:
    'Free STEM lessons and practice questions for Years 7 to 12 in Mathematics, Physics, Chemistry and Biology, organised by topic. No account needed.',
  path: '/tools/topics',
  type: 'website',
  jsonLd: [],
});

const topicUrl = (area: PublicArea, topic: PublicTopic) => `/tools/topics/${area.slug}/${topic.slug}`;

/** Topics › Topic (› Lesson). There is no page per subject, so the subject is not a crumb. */
function breadcrumbs(area: PublicArea, topic: PublicTopic, lesson?: { title: string; path: string }) {
  const crumbs = [
    { name: 'Topics', path: '/tools/topics' },
    { name: topic.name, path: topicUrl(area, topic) },
    ...(lesson ? [{ name: lesson.title, path: lesson.path }] : []),
  ];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${SITE}${c.path}` })),
  };
}

/** "Year 12 Chemistry" when every Australian curriculum teaching the topic does so in the same year, else "Chemistry". */
function areaLabel(area: PublicArea, topic: PublicTopic) {
  const years = australianYears(taughtIn(area.slug, topic.slug));
  return years.length === 1 ? `${years[0]} ${area.name}` : area.name;
}

/** `titles`: the topic's lesson titles in order (<Sym> notation is fine). */
export function topicHead(area: PublicArea, topic: PublicTopic, titles: string[]): Head {
  const n = titles.length;
  const lead = `${topic.name}: ${n} free ${area.name} ${n === 1 ? 'lesson' : 'lessons'} with practice questions.`;
  let covers = '';
  for (const t of titles.map(plainTitle)) {
    const next = covers ? `${covers}, ${t}` : t;
    if (`${lead} Covers ${next}.`.length > MAX) break;
    covers = next;
  }
  return {
    title: fitTitle([
      `${topic.name}: ${areaLabel(area, topic)} Lessons and Practice | ${SITE_NAME}`,
      `${topic.name}: ${areaLabel(area, topic)} Lessons | ${SITE_NAME}`,
      `${topic.name}: Lessons and Practice | ${SITE_NAME}`,
      `${topic.name}: Lessons | ${SITE_NAME}`,
    ]),
    description: covers ? `${lead} Covers ${covers}.` : clip(lead),
    path: topicUrl(area, topic),
    type: 'website',
    jsonLd: [breadcrumbs(area, topic)],
  };
}

/** The opening sentences of the lesson's first text section, while they are plain prose (no maths or Markdown), in `max` characters. */
function openingProse(lesson: LessonDef, max: number) {
  const first = lesson.sections.find((s) => s.kind === 'text');
  if (!first) return '';
  // The first paragraph, up to any list that starts inside it.
  const paragraph = first.body
    .split(/\n\s*\n/)[0]
    .split(/\n(?=\s*(?:[-+*]|\d+\.)\s)/)[0]
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  let out = '';
  for (const sentence of paragraph.split(/(?<=[.!?])\s+/)) {
    if (!/[.!?]$/.test(sentence) || /[$\\`|<>#_^*[\]{}]/.test(sentence) || /^(\d+\.|[-+])\s/.test(sentence)) break;
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length > max) return out || clip(sentence, max);
    out = next;
  }
  return out;
}

/** The opening prose, then what the lesson has beyond it (worked examples, practice questions) when that fits. */
function lessonDescription(area: PublicArea, topic: PublicTopic, lesson: LessonDef, title: string) {
  const prose = openingProse(lesson, MAX);
  if (prose.length < 60) {
    const full = `${title}: a free ${area.name} lesson in ${topic.name}, with worked examples and practice questions.`;
    return full.length <= MAX ? full : clip(`${title}: a ${area.name} lesson with worked examples and practice questions.`);
  }
  if (/worked example|practice question/i.test(prose)) return prose;
  for (const extra of ['Includes worked examples and practice questions.', 'Worked examples and practice questions.']) {
    const short = openingProse(lesson, MAX - extra.length - 1);
    if (short.length >= 60 && !short.endsWith('…')) return `${short} ${extra}`;
  }
  return prose;
}

export function lessonPageHead(area: PublicArea, topic: PublicTopic, lesson: LessonDef): Head {
  const title = plainTitle(lesson.title);
  const path = `${topicUrl(area, topic)}/${lesson.slug}`;
  const description = lessonDescription(area, topic, lesson, title);
  const years = australianYears(taughtIn(area.slug, topic.slug));
  return {
    title: fitTitle([
      `${title}: ${areaLabel(area, topic)} Notes and Practice | ${SITE_NAME}`,
      `${title}: ${areaLabel(area, topic)} Notes | ${SITE_NAME}`,
      `${title}: Notes and Practice | ${SITE_NAME}`,
      `${title}: Notes | ${SITE_NAME}`,
    ]),
    description,
    path,
    type: 'article',
    jsonLd: [
      breadcrumbs(area, topic, { title, path }),
      {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: title,
        description,
        url: `${SITE}${path}`,
        inLanguage: 'en',
        isAccessibleForFree: true,
        educationalLevel: years.length > 0 ? years : 'Years 7–12',
        provider: PROVIDER,
      },
    ],
  };
}

export const notFoundHead = (path: string): Head => ({
  title: 'Lesson not found · STEMina',
  description: libraryHead().description,
  path,
  type: 'website',
  jsonLd: [],
});

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The <meta> tags for a head, keyed by attribute so applyHead() can find each again. */
function metaList(head: Head): [attr: 'name' | 'property', key: string, content: string][] {
  const url = `${SITE}${head.path}`;
  return [
    ['name', 'description', head.description],
    ['property', 'og:type', head.type],
    ['property', 'og:site_name', SITE_NAME],
    ['property', 'og:title', head.title],
    ['property', 'og:description', head.description],
    ['property', 'og:url', url],
    ['property', 'og:image', IMAGE],
    // Twitter/X reads title, description and image from the og: tags.
    ['name', 'twitter:card', 'summary'],
  ];
}

/** The head as HTML, for the prerendered pages. */
export function headTags(head: Head) {
  return [
    `<title>${escapeHtml(head.title)}</title>`,
    ...metaList(head).map(([attr, key, content]) => `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`),
    `<link rel="canonical" href="${SITE}${head.path}" />`,
    // `<` is escaped so no string in the data can close the script element.
    ...head.jsonLd.map((data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`),
  ].join('\n    ');
}

/** Bring the document's head in line with `head` (on load in development, and on client-side navigation). */
export function applyHead(head: Head) {
  document.title = head.title;
  for (const [attr, key, content] of metaList(head)) {
    let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute(attr, key);
      document.head.append(meta);
    }
    meta.content = content;
  }
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.append(link);
  }
  link.href = `${SITE}${head.path}`;
}
