// /tools/topics/<area>/<topic>/<lesson>: the whole lesson top to bottom, then practice from the concept's question bank (never
// Arena questions), with the topic's lessons on the left and the Play promo and "On this page" list on the right. Quick
// checks and multiple-choice practice are marked here in the browser; other kinds show the model answer, because
// marked working needs the app.
import type { LessonDef, PublicArea, PublicTopic, QuestionDef } from '@app/content';
import { Sym } from '@app/content-ui';
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, CircleQuestionMark, Lock, Menu, Swords } from 'lucide-react';
import { PLAY_URL, lineButton } from '../home/ui';
import { PlayPromo } from './PlayPromo';
import { Practice } from './Practice';
import { Shell } from './Shell';
import { SectionView } from './Sections';
import { lessonPath, topicPath } from './content';
import { orderedArea, useCurriculum } from './order';
import { taughtIn, taughtSentence } from './taught';
import { NotFound, SECTION_ICON, kindLabel, worldArt } from './ui';

/** Practice questions shown on the page; the rest are in the app. */
const PRACTICE_CAP = 8;

/** The topic's lessons and this lesson's practice, loaded before the page renders (Learn.tsx loadLearn). */
export interface Loaded {
  lessons: LessonDef[];
  practice: QuestionDef[];
}

/** `data` is null when the topic has no lesson with this slug. */
export function LessonPage({ area, topic, slug, data }: { area: PublicArea; topic: PublicTopic; slug: string; data: Loaded | null }) {
  const lesson = data?.lessons.find((l) => l.slug === slug);
  if (!data || !lesson) return <NotFound />;
  return <Lesson area={area} topic={topic} lesson={lesson} lessons={data.lessons} practice={data.practice} />;
}

function Lesson({ area, topic, lesson, lessons, practice }: { area: PublicArea; topic: PublicTopic; lesson: LessonDef; lessons: LessonDef[]; practice: QuestionDef[] }) {
  const at = lessons.indexOf(lesson);
  const prev = lessons[at - 1];
  const next = lessons[at + 1];
  const taught = taughtSentence(taughtIn(area.slug, topic.slug));
  // At either end of the topic, step to the neighbouring topic of the same area, in the visitor's curriculum order.
  const { order } = useCurriculum();
  const ordered = orderedArea(area, order);
  const t = ordered.topics.indexOf(topic);
  const prevTopic = prev ? undefined : ordered.topics[t - 1];
  const nextTopic = next ? undefined : ordered.topics[t + 1];
  // With a curriculum, the other topics of this topic's stage; else of its catalogue group.
  const stage = order ? ordered.stages.find((s) => s.topics.includes(topic)) : undefined;
  const moreIn = stage ? stage.label : topic.group;
  const others = stage ? stage.topics.filter((o) => o !== topic) : area.topics.filter((o) => o !== topic && o.group === topic.group);
  const shown = practice.slice(0, PRACTICE_CAP);

  return (
    <Shell
      nav={
        /* Left: the topic. Every row is a public URL. */
        <nav aria-label={`${topic.name} lessons`} className="flex flex-col gap-1">
          <a href={`/tools/topics/${area.slug}`} className="flex items-center gap-2.5 px-3 py-2 text-ink">
            <img src={worldArt(area)} alt="" width={36} height={36} className="size-9 flex-none" />
            <span className="flex flex-col">
              <span className="text-15 font-bold">{area.name}</span>
              <span className="text-xs text-muted">{area.topics.length} topics</span>
            </span>
          </a>
          <a href={topicPath(area, topic)} className={`${kindLabel} px-3 pt-3 pb-1 text-xs hover:text-ink`}>
            {topic.name}
          </a>
          {lessons.map((l) => {
            const current = l === lesson;
            return (
              <a
                key={l.slug}
                href={lessonPath(area, topic, l.slug)}
                aria-current={current ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-2.5 rounded-10 px-3 py-2 text-sm ${current ? 'bg-selected font-bold text-ink' : 'text-ink-2 hover:bg-surface'}`}
              >
                <BookOpen aria-hidden size={18} className={`flex-none ${current ? 'text-brand-ink' : 'text-muted'}`} />
                <span className="min-w-0 flex-1">
                  <Sym>{l.title}</Sym>
                </span>
              </a>
            );
          })}
          <a href={`${PLAY_URL}/sign-up`} className="flex min-h-11 items-center gap-2.5 rounded-10 px-3 text-sm text-muted hover:bg-surface">
            <Swords aria-hidden size={18} className="flex-none" />
            <span className="flex-1">Topic test and ranked duels</span>
            <Lock role="img" aria-label="In the app" size={16} className="flex-none" />
          </a>
          <span className={`${kindLabel} px-3 pt-4 pb-1 text-xs`}>{moreIn ? `More in ${moreIn}` : 'Other topics'}</span>
          {others.map((o) => (
            <a key={o.slug} href={topicPath(area, o)} className="flex min-h-11 items-center gap-2.5 rounded-10 px-3 py-2 text-sm text-ink-2 hover:bg-surface">
              <span className="min-w-0 flex-1">{o.name}</span>
              <ChevronRight aria-hidden size={18} className="flex-none text-muted" />
            </a>
          ))}
        </nav>
      }
      rail={
        <>
          <PlayPromo topic={topic.name} />
          <nav aria-label="On this page" className="hidden flex-col gap-0.5 py-1 desk:flex">
            {lesson.sections.map((s, i) => {
              const Icon = SECTION_ICON[s.kind];
              return (
                <a key={i} href={`#s${i + 1}`} className="flex min-h-9 items-center gap-2.5 border-l-2 border-track px-3 text-sm text-muted hover:text-ink">
                  <Icon aria-hidden size={16} className="flex-none" />
                  <span className="min-w-0 flex-1 truncate">
                    <Sym>{s.title}</Sym>
                  </span>
                </a>
              );
            })}
            {shown.length > 0 && (
              <a href="#practice" className="flex min-h-9 items-center gap-2.5 border-l-2 border-track px-3 text-sm text-muted hover:text-ink">
                <CircleQuestionMark aria-hidden size={16} className="flex-none" />
                Practice, {shown.length} {shown.length === 1 ? 'question' : 'questions'}
              </a>
            )}
          </nav>
        </>
      }
    >
      {/* Centre: one concept, one page. The lesson reads top to bottom, then its questions. */}
      <main className="w-full max-w-[760px] min-w-0 justify-self-center">
        <a href={topicPath(area, topic)} className="mb-4 flex min-h-11 items-center gap-2 rounded-12 border border-line bg-surface px-3 text-sm font-semibold text-ink desk:hidden">
          <Menu aria-hidden size={20} className="flex-none text-muted" />
          <span className="min-w-0 flex-1 truncate">
            {area.name} · {topic.name}
          </span>
        </a>
        <div className="flex flex-col gap-3.5 pb-6">
          <h1 className="font-display text-xl leading-[1.12] font-bold tracking-display tablet:text-2xl">
            <Sym>{lesson.title}</Sym>
          </h1>
          <p className="text-md leading-[1.55] text-ink-2">
            <Sym>{lesson.summary}</Sym>
          </p>
          {taught && <p className="text-sm text-muted">Taught: {taught}</p>}
          <div className="flex max-w-full gap-1.5 self-start rounded-12 border border-line bg-surface p-1">
            <a href="#lesson" className="flex min-h-10 items-center gap-2 rounded-8 bg-selected px-3.5 text-sm font-bold text-brand-ink">
              <BookOpen aria-hidden size={18} />
              {lesson.minutes} min
            </a>
            {shown.length > 0 && (
              <a href="#practice" className="flex min-h-10 items-center gap-2 rounded-8 px-3.5 text-sm font-semibold text-ink-2">
                <CircleQuestionMark aria-hidden size={18} />
                {shown.length} {shown.length === 1 ? 'question' : 'questions'}
              </a>
            )}
          </div>
        </div>

        <article id="lesson">
          {lesson.sections.map((s, i) => (
            <SectionView key={i} id={`s${i + 1}`} section={s} />
          ))}
        </article>

        <section id="practice" aria-label="Practice" className="flex flex-col gap-4 border-t border-track py-7">
          {shown.length > 0 && <Practice key={lesson.slug} questions={shown} more={practice.length > shown.length} />}
          <nav aria-label="Lessons" className="flex gap-3">
            {(prev || prevTopic) && (
              <a href={prev ? lessonPath(area, topic, prev.slug) : topicPath(area, prevTopic!)} className={`${lineButton} min-h-15 min-w-0 flex-1 justify-start px-4`}>
                <ArrowLeft aria-hidden size={20} className="flex-none text-muted" />
                <span className="flex min-w-0 flex-col items-start">
                  <span className="text-xs font-medium text-muted">{prev ? 'Previous' : 'Previous topic'}</span>
                  <span className="max-w-full truncate text-sm">
                    <Sym>{prev ? prev.title : prevTopic!.name}</Sym>
                  </span>
                </span>
              </a>
            )}
            {(next || nextTopic) && (
              <a href={next ? lessonPath(area, topic, next.slug) : topicPath(area, nextTopic!)} className={`${lineButton} min-h-15 min-w-0 flex-1 justify-end px-4`}>
                <span className="flex min-w-0 flex-col items-end">
                  <span className="text-xs font-medium text-muted">{next ? 'Next' : 'Next topic'}</span>
                  <span className="max-w-full truncate text-sm">
                    <Sym>{next ? next.title : nextTopic!.name}</Sym>
                  </span>
                </span>
                <ArrowRight aria-hidden size={20} className="flex-none text-muted" />
              </a>
            )}
          </nav>
        </section>
      </main>
    </Shell>
  );
}
