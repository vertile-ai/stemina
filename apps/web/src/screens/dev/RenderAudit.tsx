// Development only (the route exists only in `pnpm dev`): renders one course's content through the real screens so
// scripts/render-audit.mjs can check every lesson section and question as a student sees it.
//   /dev/render?course=<id>&part=lessons|practice|arena&from=0&to=40
// Each item is wrapped in [data-audit="<kind>:<id>"]. Lessons: the Lesson screen opened at each section (checks
// answered wrong, so the explanation shows). Practice: the Practice question answered wrong (feedback, marking steps,
// worked solution, every hint in Mina's aside). Arena: the live round (a real 20 s timer; the audit reads it well before then).
import type { LessonView, MarkResult, MatchView, QuestionView } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { api, enc } from '../../lib/api';
import { ErrorState, Loading, Rich } from '../../ui';
import { Round } from '../arena/Match';
import { LessonScreen } from '../learn/Lesson';
import { Question } from '../practice/Session';

interface DevQuestion {
  arena: boolean;
  view: QuestionView;
  result: MarkResult;
  pick: number | null;
  labels: number[] | null;
  hints: string[];
  whyWrong: string[];
  tag: string;
}
interface DevRender {
  course: { id: string; name: string };
  lessons: LessonView[];
  questions: DevQuestion[];
}

const noop = () => {};

export default function RenderAudit() {
  const [params] = useSearchParams();
  const course = params.get('course') ?? '';
  const part = params.get('part') ?? 'lessons';
  const from = Number(params.get('from') ?? 0);
  const to = Number(params.get('to') ?? 1e9);
  const q = useQuery({ queryKey: ['dev-render', course], queryFn: () => api<DevRender>(`/api/dev/render/${enc(course)}`), staleTime: Infinity });
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  const d = q.data;
  const sections = d.lessons.flatMap((l) => l.sections.map((s, i) => ({ l, s, i })));
  const practice = d.questions.filter((x) => !x.arena);
  const arena = d.questions.filter((x) => x.arena && x.view.kind === 'mcq');
  const total = part === 'lessons' ? sections.length : part === 'practice' ? practice.length : arena.length;
  return (
    <div id="render-audit" data-total={total} data-course={d.course.id}>
      {part === 'lessons' &&
        sections.slice(from, to).map(({ l, s, i }) => (
          <div key={`${l.id}#${i}`} data-audit={`section:${l.id}#${i}`} data-kind={s.kind}>
            <LessonScreen
              lesson={{ ...l, progress: { ...l.progress, sectionIndex: i } }}
              initialChecks={s.kind === 'check' ? { [i]: { choice: (s.answer + 1) % s.options.length, result: { correct: false, answer: s.answer, explain: s.explain, mastery: null } } } : undefined}
            />
          </div>
        ))}
      {part === 'practice' &&
        practice.slice(from, to).map((x) => (
          <div key={x.view.id} data-audit={`practice:${x.view.id}`} data-kind={x.view.kind}>
            <Question
              sessionId="dev"
              question={x.view}
              position={1}
              total={5}
              hintsLeft={x.hints.length}
              initialHints={x.hints}
              initialMina={x.result.mina}
              result={x.result}
              finishing={false}
              onAnswered={noop}
              onNext={noop}
              onSwapped={noop}
              initialPick={x.pick}
              initialLabels={x.labels}
            />
            {/* The other "why this option is wrong" lines, styled as the feedback line shows them. */}
            {x.whyWrong.map((w, i) => (
              <p key={i} data-audit-extra="whyWrong" className="mx-auto box-border max-w-[1120px] px-4 text-16 leading-normal text-ink-2 sm:px-6">
                <Rich text={w} inline />
              </p>
            ))}
          </div>
        ))}
      {part === 'arena' && arena.slice(from, to).map((x) => <ArenaItem key={x.view.id} x={x} courseId={d.course.id} courseName={d.course.name} />)}
    </div>
  );
}

function ArenaItem({ x, courseId, courseName }: { x: DevQuestion; courseId: string; courseName: string }) {
  const now = new Date();
  const side = { handle: 'you', companionId: null, rank: 'Silver II', tier: null, score: 0, answered: false, answers: [], ghost: false };
  const v: MatchView = {
    id: 'dev',
    kind: 'ranked',
    stage: 'normal',
    courseId,
    courseName,
    scopeLabel: 'Whole course',
    status: 'live',
    serverNow: now.toISOString(),
    autoStartAt: null,
    stageLabel: null,
    me: side,
    opponent: { ...side, handle: 'opponent' },
    round: 1,
    question: { round: 1, tag: x.tag, stem: x.view.stem, options: x.view.options ?? [], startedAt: now.toISOString(), endsAt: new Date(now.getTime() + 20_000).toISOString() },
    reveal: null,
    nextAt: null,
    tags: [],
    team: null,
    companion: null,
    result: null,
    waitingForOpponent: false,
  };
  return (
    <div data-audit={`arena:${x.view.id}`} data-kind="mcq">
      <Round v={v} matchId="dev" onView={noop} onClose={noop} onResult={noop} />
    </div>
  );
}
