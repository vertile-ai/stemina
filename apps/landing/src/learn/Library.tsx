// /tools/topics: every area of the public catalogue, each topic with a link to every lesson it teaches. No lesson file loads
// here; lesson titles and slugs come from the lesson heads (content.ts lessonHead).
import { Sym } from '@app/content-ui';
import { BookOpen, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { num } from '../home/ui';
import { Select } from '../ui';
import { AREAS, lessonHead, lessonPath, topicPath } from './content';
import { CURRICULA, orderedArea, useCurriculum } from './order';
import { PlayPromo } from './PlayPromo';
import { Shell } from './Shell';
import { kindLabel, learnWrap, worldArt } from './ui';

const ORDER_OPTIONS = [{ value: 'default', label: 'Default' }, ...CURRICULA.map((o) => ({ value: o.id, label: o.name }))];

export function Library({ areaSlug }: { areaSlug?: string }) {
  const curriculum = useCurriculum();
  // The home page's subject tiles link to /tools/topics/<area>, which opens here scrolled to that area.
  useEffect(() => {
    const target = areaSlug ?? (location.hash && decodeURIComponent(location.hash.slice(1)));
    if (target) document.getElementById(target)?.scrollIntoView();
  }, [areaSlug]);

  const nav = (
    <nav aria-label="Subjects" className="flex flex-col gap-1">
      {AREAS.map((a) => (
        <a key={a.slug} href={`#${a.slug}`} className="flex min-h-11 items-center gap-2.5 rounded-10 px-3 py-2 text-ink hover:bg-surface">
          <img src={worldArt(a)} alt="" width={36} height={36} className="size-9 flex-none" />
          <span className="flex flex-col">
            <span className="text-15 font-bold">{a.name}</span>
            <span className="text-xs text-muted">{a.topics.length} topics</span>
          </span>
        </a>
      ))}
    </nav>
  );

  return (
    <main>
      <div className="bg-navy pt-5 text-on-navy sm:pt-6">
        <div className={`${learnWrap} desk:pb-6`}>
          <p className="text-xs text-on-navy-2">Tools / Topics</p>
          <h1 className="mt-3 font-display text-xl leading-tight font-semibold sm:text-2xl">Topics</h1>
          <p className="mt-2 text-sm text-on-navy-2">Browse STEM lessons and practice questions by subject.</p>
          <nav aria-label="Subjects" className="mt-4 flex overflow-x-auto sm:mt-5 desk:hidden">
            {AREAS.map((a) => (
              <a key={a.slug} href={`#${a.slug}`} className="rounded-t-sm px-3.5 py-3 text-sm font-semibold text-on-navy-2 hover:bg-paper hover:text-navy">
                {a.name}
              </a>
            ))}
          </nav>
        </div>
      </div>
      <Shell nav={nav} rail={<PlayPromo />}>
        <div className="flex min-w-0 flex-col gap-10">
          <label className="flex items-center gap-3">
            <span className="flex-none text-sm font-semibold text-ink-2">Order</span>
            <Select label="Order" value={curriculum.id} onChange={curriculum.set} options={ORDER_OPTIONS} className="w-full max-w-60" />
          </label>
          {AREAS.map((a) => {
            const lessons = a.topics.reduce((n, t) => n + t.concepts.length, 0);
            return (
              <section key={a.slug} id={a.slug} aria-labelledby={`${a.slug}-h`} className="flex scroll-mt-4 flex-col gap-5">
                <div className="flex items-center gap-4">
                  <img src={worldArt(a)} alt="" width={56} height={56} className="size-14 flex-none" />
                  <div className="flex flex-col gap-0.5">
                    <h2 id={`${a.slug}-h`} className={`${num} text-xl font-bold`}>
                      {a.name}
                    </h2>
                    <span className="text-sm text-muted">
                      {a.field ? `${a.field} · ` : ''}
                      {a.topics.length} topics · {lessons} lessons
                    </span>
                  </div>
                  {a.slug === 'chemistry' && <a href="/tools/periodic-table" className="ml-auto text-sm font-semibold text-ink underline underline-offset-4">Periodic table</a>}
                </div>
                {orderedArea(a, curriculum.order).stages.map((g) => (
                  <div key={g.label ?? a.slug} className="flex flex-col gap-3">
                    {g.label && <h3 className={kindLabel}>{g.label}</h3>}
                    {g.topics.map((t) => (
                      <div key={t.slug} className="rounded-sm border border-line bg-paper">
                        <div className="flex items-center gap-3 border-b border-line-2 bg-wash px-4 py-3">
                          <a href={topicPath(a, t)} className="min-w-0 flex-1 text-base font-bold text-ink hover:underline">
                            {t.name}
                          </a>
                          <span className="flex flex-none items-center gap-1 text-13 text-muted">
                            {t.concepts.length} {t.concepts.length === 1 ? 'lesson' : 'lessons'}
                            <ChevronRight aria-hidden size={16} />
                          </span>
                        </div>
                        <ul className="grid grid-cols-1 gap-x-6 px-4 py-2 tablet:grid-cols-2">
                          {t.concepts.map((code) => {
                            const head = lessonHead(code);
                            return (
                              <li key={code}>
                                <a href={lessonPath(a, t, head.slug)} className="flex min-h-11 items-center gap-2.5 py-1.5 text-sm leading-snug text-ink-2 hover:text-navy hover:underline">
                                  <BookOpen aria-hidden size={16} className="flex-none text-muted" />
                                  <span className="min-w-0">
                                    <Sym>{head.title}</Sym>
                                  </span>
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      </Shell>
    </main>
  );
}
