import type { QuestionView } from '@app/shared';
import { downloadWorksheet } from '@app/worksheet';
import { renderToStaticMarkup } from 'react-dom/server';
import { Figure, Rich } from '../../ui';

export async function exportQuestions(title: string, questions: QuestionView[]) {
  if (!questions.length) throw Error('No questions available');
  const body = document.createElement('div');
  body.innerHTML = renderToStaticMarkup(<>
    <h1>{title}</h1>
    {questions.map((q, i) => <section key={q.id}>
      <div><strong>{i + 1}. {q.conceptName} · {q.marks} {q.marks === 1 ? 'mark' : 'marks'}</strong><Rich text={q.stem} /></div>
      {q.figure && <div><Figure figure={q.figure} /></div>}
      {q.options?.map((option, j) => <div key={j}>{String.fromCharCode(65 + j)}. {q.optionFigures?.[j] ? <Figure compact figure={q.optionFigures[j]} /> : <Rich inline text={option} />}</div>)}
      {q.terms && <p>{q.terms.join(' · ')}</p>}
      {q.markers && Array.from({length: q.markers}, (_, j) => <p key={j}>{j + 1}. __________________</p>)}
      {q.kind === 'numeric' && <p>Answer: __________________ {q.unit} {q.sigFigs && '(' + q.sigFigs + ' significant figures)'}</p>}
      {q.kind === 'worked' && <p>Working: ____________________________________</p>}
    </section>)}
  </>);
  const blocks = [body.firstElementChild as HTMLElement, ...body.querySelectorAll<HTMLElement>('section > *')];
  await downloadWorksheet(title, blocks);
}
