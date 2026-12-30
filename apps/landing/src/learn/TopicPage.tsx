// /tools/topics/<area>/<topic>: the topic's lessons in catalogue order, each linking to its lesson page, with the area's topics
// on the left and the Play promo on the right. Lessons come from the lesson heads, so no lesson file loads here.
import type { PublicArea, PublicTopic } from '@app/content';
import { Sym } from '@app/content-ui';
import { ChevronRight, Clock } from 'lucide-react';
import { num } from '../home/ui';
import { lessonHead, lessonPath, topicPath } from './content';
import { orderedArea, useCurriculum } from './order';
import { taughtIn, taughtSentence } from './taught';
import { PlayPromo } from './PlayPromo';
import { Shell } from './Shell';
import { kindLabel, worldArt } from './ui';

export function TopicPage({ area, topic }: { area: PublicArea; topic: PublicTopic }) {
  const lessons = topic.concepts.map(lessonHead);
  const taught = taughtSentence(taughtIn(area.slug, topic.slug));
  const { order } = useCurriculum();

  const nav = (
    <nav aria-label={`${area.name} topics`} className="flex flex-col gap-1">
      <a href={`/tools/topics/${area.slug}`} className="flex items-center gap-2.5 px-3 py-2 text-ink">
        <img src={worldArt(area)} alt="" width={36} height={36} className="size-9 flex-none" />
        <span className="flex flex-col">
          <span className="text-15 font-bold">{area.name}</span>
          <span className="text-xs text-muted">{area.topics.length} topics</span>
        </span>
      </a>
      {orderedArea(area, order).stages.flatMap((s) =>
        s.topics.map((o, i) => {
          const current = o === topic;
          return (
            <div key={o.slug} className="flex flex-col">
              {s.label && i === 0 && <span className={`${kindLabel} px-3 pt-3 pb-1 text-xs`}>{s.label}</span>}
              <a
                href={topicPath(area, o)}
                aria-current={current ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-10 px-3 py-2 text-sm ${current ? 'bg-selected font-bold text-ink' : 'text-ink-2 hover:bg-surface'}`}
              >
                {o.name}
              </a>
            </div>
          );
        }),
      )}
    </nav>
  );

  return (
    <Shell nav={nav} rail={<PlayPromo topic={topic.name} />}>
      <main className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-4">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink-2">
            <a href="/tools/topics" className="hover:text-ink">
              Topics
            </a>
            <ChevronRight aria-hidden size={16} className="flex-none text-muted" />
            <a href={`/tools/topics/${area.slug}`} className="hover:text-ink">
              {area.name}
            </a>
          </nav>
          <div className="flex items-center gap-4">
            <img src={worldArt(area)} alt="" width={64} height={64} className="size-16 flex-none" />
            <div className="flex flex-col gap-0.5">
              <h1 className={`${num} text-2xl leading-[1.12] font-bold tablet:text-3xl`}>{topic.name}</h1>
              <span className="text-sm text-muted">
                {area.name} · {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
              </span>
              {taught && <span className="text-sm text-muted">Taught: {taught}</span>}
            </div>
          </div>
        </div>

        <ol className="rounded-sm border border-line bg-paper">
          {lessons.map((l, i) => (
            <li key={l.slug} className="border-line-2 not-first:border-t">
              <a href={lessonPath(area, topic, l.slug)} className="flex items-start gap-3 px-4 py-3.5 text-ink hover:bg-wash">
                <span aria-hidden className="flex size-7 flex-none items-center justify-center rounded-8 bg-track font-display text-xs">
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-base font-bold">
                    <Sym>{l.title}</Sym>
                  </span>
                  <span className="text-sm leading-normal text-ink-2">
                    <Sym>{l.summary}</Sym>
                  </span>
                </span>
                <span className="flex flex-none items-center gap-1 text-13 text-muted">
                  <Clock aria-hidden size={14} />
                  {l.minutes} min
                </span>
                <ChevronRight aria-hidden size={18} className="flex-none self-center text-muted" />
              </a>
            </li>
          ))}
        </ol>
      </main>
    </Shell>
  );
}
