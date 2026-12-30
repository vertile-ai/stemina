// Mina in practice and lessons (POST /api/mina/aside): the AI prompt built from the question or lesson in view, and the
// suggestion chips. Every answer comes from the model; the route loads the data (routes/practice.ts) and performs
// actions such as swapping in a harder question. Pure functions.
import type { LessonSection, QuestionBody, QuestionKind, TutorStyle } from '@app/shared';
import { loadPrompt } from '../ai/prompts';
import { dayIn } from './ids';

export interface MinaQuestion {
  kind: QuestionKind;
  stem: string;
  body: QuestionBody;
  hints: string[];
  solution: string;
  conceptName: string;
}

export interface MinaContext {
  question?: MinaQuestion;
  /** Has the learner answered the current question? Mina explains options and the method only afterwards. */
  answered?: { correct: boolean; choice: number | null } | null;
  hintsShown?: number;
  hintsLeft?: number;
  lesson?: { title: string; sections: LessonSection[] };
  /** Latest diagnosis on this concept ("Marks slip when you swap K_c and Q"). */
  diagnosis?: string | null;
  /** No question or lesson in view ("Ask Stemina" on the dashboard): what Mina knows about the learner's study. */
  general?: {
    weakest: { name: string; score: number } | null;
    diagnosis: { conceptName: string; note: string } | null;
    lessons: { title: string; sections: LessonSection[] }[];
  };
}

const LETTERS = 'ABCD';
export const letter = (i: number) => LETTERS[i] ?? String(i + 1);

/** Suggestion chips for the current state ("Why is B wrong?", "Harder one"): prompts the learner can send. */
export function suggestionsFor(ctx: MinaContext): string[] {
  const q = ctx.question;
  if (!q) return ctx.lesson ? ['Give me an example', 'Key idea?', 'Common mistakes'] : [];
  const tiles = q.body.kind === 'mcq' ? q.body.options : q.body.kind === 'numeric' ? q.body.options : undefined;
  const answer = q.body.kind === 'mcq' ? q.body.answer : -1;
  if (ctx.answered && tiles?.length) {
    const ask = ctx.answered.choice != null && !ctx.answered.correct ? ctx.answered.choice : tiles.findIndex((_, i) => i !== (answer >= 0 ? answer : ctx.answered!.choice));
    return [`Why is ${letter(Math.max(0, ask))} wrong?`, 'Harder one'];
  }
  if (ctx.answered) return ['Show the method', 'Harder one'];
  return ['How do I start?', 'Harder one'];
}

const lessonTexts = (sections: LessonSection[]) =>
  sections.flatMap((s) =>
    s.kind === 'text' ? [s.body] : s.kind === 'example' ? [s.problem, ...s.steps.map((x) => `${x.text}. ${x.why ?? ''}`), s.answer] : s.kind === 'check' ? [s.explain] : [...s.points, ...(s.mistakes ?? [])],
  );

/** One instruction paragraph per tutor style, appended to the AI system prompt. 'coach' is the original behaviour. */
export const TUTOR_STYLE_PROMPT: Record<TutorStyle, string> = {
  coach: 'Tutor style: coach. Be encouraging and break the work into small steps. Prefer a hint for the next step over the whole method, and praise real progress briefly.',
  socratic: 'Tutor style: socratic. Answer with guiding questions that lead the learner to the idea themselves. Never give the answer or the method first; ask one focused question at a time, and only confirm or correct once they have tried.',
  direct: 'Tutor style: direct. Give the shortest correct explanation that answers the question. No greetings, praise or small talk; no closing question unless it is needed.',
};

/** The AI system prompt (src/ai/prompts/mina-aside.md) with the learner's tutor style appended. */
export function minaSystemPrompt(style: TutorStyle): string {
  return `${loadPrompt('mina-aside')}\n\n${TUTOR_STYLE_PROMPT[style]}`;
}

/**
 * The user message for an AI answer (system prompt: src/ai/prompts/mina-aside.md). While a practice question is unanswered, its solution, answer, model answer and unseen hints are
 * left out entirely, so the model cannot give them away.
 */
export function minaAiPrompt(text: string, ctx: MinaContext): string {
  const parts: string[] = [];
  const q = ctx.question;
  if (q) {
    const open = !ctx.answered;
    const b = q.body;
    const lines = [`Practice question (${q.conceptName}, ${q.kind}): ${q.stem}`];
    if ((b.kind === 'mcq' || b.kind === 'numeric') && b.options?.length) lines.push(`Options: ${b.options.map((o, i) => `${letter(i)}. ${o}`).join(' | ')}`);
    if (b.kind === 'numeric' && b.unit) lines.push(`Answer unit: ${b.unit}`);
    if (b.kind === 'label') lines.push(`Terms to place on the numbered markers: ${b.terms.join(', ')}`);
    const hints = open ? q.hints.slice(0, ctx.hintsShown ?? 0) : q.hints;
    if (hints.length) lines.push(`Hints${open ? ' already shown' : ''}: ${hints.join(' / ')}`);
    if (open) {
      lines.push('Status: NOT yet answered. Do not give the answer or the full solution; guide the learner.');
    } else {
      const a = ctx.answered!;
      lines.push(`Status: answered, ${a.correct ? 'correctly' : 'incorrectly'}${a.choice != null ? ` (chose ${letter(a.choice)})` : ''}.`);
      if (b.kind === 'mcq') {
        lines.push(`Correct option: ${letter(b.answer)}`);
        if (b.whyWrong) lines.push(`Why options are wrong: ${Object.entries(b.whyWrong).map(([i, w]) => `${letter(Number(i))}: ${w}`).join(' | ')}`);
      }
      if (b.kind === 'numeric') lines.push(`Answer: ${b.answer}${b.unit ? ` ${b.unit}` : ''}`);
      if (b.kind === 'worked') lines.push(`Model answer: ${b.modelAnswer}`);
      if (b.kind === 'label') lines.push(`Answer: ${b.answer.map((t, i) => `${i + 1} → ${b.terms[t]}`).join(', ')}`);
      lines.push(`Solution: ${q.solution}`);
    }
    if (ctx.diagnosis) lines.push(`Learner's recent slip on this concept: ${ctx.diagnosis}`);
    parts.push(lines.join('\n'));
  }
  if (ctx.lesson) parts.push(`Lesson "${ctx.lesson.title}":\n${lessonTexts(ctx.lesson.sections).join('\n').slice(0, 4000)}`);
  if (ctx.general) {
    const g = ctx.general;
    const lines = ['The learner asked from the dashboard (no question or lesson open).'];
    if (g.weakest) lines.push(`Weakest concept: ${g.weakest.name} (mastery ${g.weakest.score}/100).`);
    if (g.diagnosis) lines.push(`Latest diagnosis on ${g.diagnosis.conceptName}: ${g.diagnosis.note}`);
    if (g.lessons.length) lines.push(`Lessons on Stemina: ${g.lessons.map((l) => l.title).join(', ').slice(0, 1500)}`);
    parts.push(lines.join('\n'));
  }
  parts.push(`Learner: ${text}`);
  return parts.join('\n\n');
}

export interface RecentActivity {
  practice: { concept: string; questions: number; correct: number; last: Date }[];
  lessons: { title: string; finished: boolean; at: Date }[];
  asked: { text: string; at: Date }[];
}

/** "today", "yesterday" or "3 days ago", counted in the learner's calendar days. */
export function daysAgo(at: Date, now: Date, timeZone: string): string {
  const n = Math.round((Date.parse(dayIn(timeZone, now)) - Date.parse(dayIn(timeZone, at))) / 86_400_000);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}

/** The recent-activity lines of the home suggestions message (system prompt: src/ai/prompts/mina-suggest.md). */
export function recentActivityLines(a: RecentActivity, now: Date, timeZone: string, days = 7): string[] {
  const when = (d: Date) => daysAgo(d, now, timeZone);
  const lines = [
    ...a.practice.map((p) => `Practised ${p.concept}: ${p.questions} question${p.questions === 1 ? '' : 's'}, ${p.correct} correct (${when(p.last)}).`),
    ...a.lessons.map((l) => l.finished ? `Finished lesson "${l.title}" (${when(l.at)}).` : `Opened lesson "${l.title}", not finished (${when(l.at)}).`),
    ...a.asked.map((m) => {
      const t = m.text.replace(/\s+/g, ' ').trim();
      return `Asked you: "${t.length > 120 ? `${t.slice(0, 117)}...` : t}" (${when(m.at)}).`;
    }),
  ];
  return lines.length ? lines : [`No activity in the last ${days} days.`];
}
