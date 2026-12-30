import { can, type Assessment, type AssessmentAnswer, type AssessmentList } from '@app/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { assessmentFields, createQuestionEditor, readQuestions } from '../../../../classes-web/public/assessment-editor.js';
import { renderMarkdown } from '../../../../classes-web/src/markdown.js';
import { useMe } from '../../app/session';
import { api, enc } from '../../lib/api';
import { Button, Card, ErrorState, Field, Figure, Input, Loading, TextArea, inputClass } from '../../ui';
import './editor.css';

function Markdown({ text }: { text: string }) {
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let current = true;
    void renderMarkdown(text).then(node => { if (current) target.current?.replaceChildren(node); });
    return () => { current = false; };
  }, [text]);
  return <div className="rich" ref={target} />;
}

export default function Assessments() {
  const { id } = useParams();
  return <main className="mx-auto flex w-full max-w-[800px] flex-col gap-5 px-4 py-6">
    <Link to={id ? '/assessments' : '/practice'}>{id ? '← Assessments' : '← Practice'}</Link>
    {id ? <Detail key={id} id={id} /> : <Listing />}
  </main>;
}

function Listing() {
  const me = useMe();
  const list = useQuery({ queryKey: ['assessments'], queryFn: () => api<AssessmentList>('/api/assessments') });
  if (list.isPending) return <Loading />;
  if (list.error) return <ErrorState error={list.error} />;
  const { students, items } = list.data;
  const messages = items.filter(item => item.reminder);
  return <>
    <h1 className="text-28">Assessments</h1>
    {can(me?.role, 'tutoring.manage') && (students.length ? <Author students={students} /> :
      <p><Link to="/tutoring">Match a tutoring request</Link> to assign work to that student.</p>)}
    <Card><h2 className="text-20">Assigned work</h2>
      {items.length ? items.map(item => <p key={item.id} className="py-2"><Link to={'/assessments/' + enc(item.id)}>{item.title}</Link> · {item.assessmentType} · {item.status}{item.due && ' · Due ' + item.due}</p>) : <p>No assessments yet.</p>}
    </Card>
    <Card><h2 className="text-20">Inbox</h2>{messages.length ? messages.map(item => <p key={item.id}><Link to={'/assessments/' + enc(item.id)}>{item.reminder}</Link></p>) : <p>No reminders yet.</p>}</Card>
  </>;
}

function Author({ students }: { students: AssessmentList['students'] }) {
  const editors = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const [student, setStudent] = useState(students[0].id);
  const [bankOpen, setBankOpen] = useState(false);
  const [picked, setPicked] = useState<{id:string; prompt:string; marks:number}[]>([]);
  const bank = useQuery({queryKey: ['assessment-bank', student], enabled: bankOpen,
    queryFn: () => api<typeof picked>('/api/assessments/bank/' + enc(student))});
  const bankSelect = useRef<HTMLSelectElement>(null);
  const add = () => editors.current?.append(createQuestionEditor(renderMarkdown));
  useEffect(() => { if (!editors.current?.children.length) add(); }, []);
  const publish = useMutation({ mutationFn: (body: object) => api<{id: string}>('/api/assessments', {body}), onSuccess: data => nav('/assessments/' + enc(data.id)) });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    publish.mutate({ ...Object.fromEntries(new FormData(e.currentTarget)), questions: [...readQuestions(e.currentTarget), ...picked.map(q => ({bankId: q.id, marks: q.marks}))] });
  }
  return <Card><form className="assessment-editor flex flex-col gap-4" onSubmit={submit}>
    <h2 className="text-20">Create an assessment</h2>
    <Field label="Student"><select className={inputClass} name="student" value={student} onChange={e => { setStudent(e.target.value); setPicked([]); }}>{students.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</select></Field>
    <Field label="Title"><Input name="title" required maxLength={160} /></Field>
    <div className="grid gap-3 sm:grid-cols-2" dangerouslySetInnerHTML={{__html: assessmentFields()}} />
    <Field label="Due (end of day, Adelaide)"><Input name="due" type="date" /></Field>
    <div data-track="assessment.editor" className="flex flex-col gap-4" ref={editors} onClick={e => {
      const target = (e.target as HTMLElement).closest('[data-action="remove"]');
      if (target) target.closest('fieldset')?.remove();
    }} />
    {picked.map(q => <div key={q.id} className="flex flex-col gap-2"><Markdown text={q.prompt} />
      <Field label="Maximum marks"><Input type="number" min="1" max="100" required value={q.marks || ''} onChange={e => setPicked(picked.map(item => item.id === q.id ? {...item, marks:Number(e.target.value)} : item))} /></Field>
      <Button data-track="assessment.remove_question" variant="quiet" onClick={() => setPicked(picked.filter(item => item.id !== q.id))}>Remove question</Button>
    </div>)}
    {bankOpen && <div>{bank.isPending ? <Loading /> : bank.error ? <ErrorState error={bank.error} /> : <>
      <Field label="Course question bank"><select className={inputClass} ref={bankSelect}>
        {bank.data.filter(q => !picked.some(p => p.id === q.id)).map(q => <option value={q.id} key={q.id}>{q.prompt}</option>)}
      </select></Field>
      <Button data-track="assessment.bank_add" variant="secondary" onClick={() => {
        const question = bank.data.find(q => q.id === bankSelect.current?.value);
        if (question) setPicked([...picked, question]);
      }}>Add selected question</Button></>}</div>}
    <div className="flex flex-wrap gap-3"><Button data-track="assessment.add_question" variant="secondary" onClick={add}>Add question</Button><Button data-track="assessment.bank_toggle" variant="secondary" onClick={() => setBankOpen(!bankOpen)}>Question bank</Button><Button data-track="assessment.publish" type="submit" disabled={publish.isPending}>Publish to student</Button></div>
    {publish.error && <ErrorState error={publish.error} />}
  </form></Card>;
}

type View = Assessment & { teacher: boolean };
function Detail({ id }: { id: string }) {
  const path = '/api/assessments/' + enc(id);
  const query = useQuery({ queryKey: ['assessments', id], queryFn: () => api<View>(path) });
  const [i, setIndex] = useState(0);
  const [dirty, setDirty] = useState(false);
  const change = useMutation({ mutationFn: ({action, body}: {action: string; body: object}) => api(path + '/' + action, {body}),
    onSuccess: () => query.refetch() });
  const pdf = useMutation({mutationFn: async () => {
    const { downloadHomework } = await import('@app/worksheet/homework');
    const { renderToStaticMarkup } = await import('react-dom/server');
    await downloadHomework(query.data!, renderMarkdown, figure => {
      const node = document.createElement('div');
      node.innerHTML = renderToStaticMarkup(<Figure figure={figure} />);
      return node;
    });
  }});
  if (query.isPending) return <Loading />;
  if (query.error) return <ErrorState error={query.error} />;
  const r = query.data;
  const q = r.questions[i];
  const a = r.answers[i];
  const writing = !r.teacher && r.status === 'Assigned' && !a.locked;
  const preview = r.teacher || r.status === 'Reviewed' || a.locked;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const answer: AssessmentAnswer = q.kind === 'multi' ? { text: '', selected: f.getAll('option').map(Number) } : { text: String(f.get('answer') || '') };
    change.mutate({ action: r.reviewMode === 'immediate' ? 'check' : 'answer', body: {index: i, answer} },
      {onSuccess: () => { setDirty(false); if (r.reviewMode === 'final' && i + 1 < r.questions.length) setIndex(i + 1); }});
  }
  return <>
    <h1 className="text-28">{r.title}</h1><p className="text-muted">{r.assessmentType} · {r.status}{r.due && ' · Due ' + r.due + ' (end of day, Adelaide)'}</p>
    <div><Button data-track="assessment.pdf" size="md" variant="secondary" disabled={pdf.isPending} onClick={() => pdf.mutate()}>{pdf.isPending ? 'Preparing PDF…' : 'Download PDF'}</Button></div>
    <nav aria-label="Questions" className="flex flex-wrap gap-2">{r.questions.map((_, n) => <Button data-track="assessment.question_nav" key={n} size="sm" variant={n === i ? 'primary' : 'secondary'} disabled={change.isPending || dirty} onClick={() => setIndex(n)}>{n + 1}</Button>)}</nav>
    <Card><form key={i} onChange={() => setDirty(true)} className="flex flex-col gap-4" onSubmit={submit}>
      <h2 className="text-20">Question {i + 1} · {q.marks} {q.marks === 1 ? 'mark' : 'marks'}</h2><Markdown text={q.prompt} />{q.figure && <Figure figure={q.figure} />}
      {q.options.length ? q.options.map((opt, j) => <label key={j} className="flex items-center gap-3">
        <input type={q.kind === 'multi' ? 'checkbox' : 'radio'} name={q.kind === 'multi' ? 'option' : 'answer'} value={q.kind === 'multi' ? j : opt}
          defaultChecked={q.kind === 'multi' ? a.selected?.includes(j) : a.text === opt} disabled={!writing || change.isPending} />{q.optionFigures?.[j] ? <Figure compact figure={q.optionFigures[j]} /> : <Markdown text={opt} />}
      </label>) : <Field label="Student answer"><TextArea name="answer" defaultValue={a.text} readOnly={!writing} /></Field>}
      {writing && <Button data-track="assessment.save_answer" type="submit" disabled={change.isPending}>{r.reviewMode === 'immediate' ? 'Submit and review answer' : 'Save answer'}</Button>}
      {preview && <div>{q.correct?.map(j => <Markdown key={j} text={'Correct answer: ' + q.options[j]} />)}
        {q.answer && <Markdown text={'Model answer: ' + q.answer} />}{q.solution && <Markdown text={q.solution} />}
        {r.review[i] ? <p>Score: {r.review[i]?.mark} / {q.marks} {r.review[i]?.feedback}</p> : a.locked && <p>Your tutor will mark this response.</p>}
      </div>}
    </form></Card>
    {!r.teacher && r.status === 'Assigned' && <Button data-track="assessment.submit" disabled={change.isPending || dirty || !r.answers.every(a => a.text || a.selected?.length)} onClick={() => change.mutate({action:'submit',body:{}})}>Hand in assessment</Button>}
    {r.teacher && r.status === 'Submitted' && <Card><form className="flex flex-col gap-3" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      change.mutate({action:'release',body:{review:r.questions.map((_, n) => ({mark:Number(f.get('mark' + n)),feedback:String(f.get('feedback' + n) || '')}))}});
    }}><h2 className="text-20">Mark assessment</h2>{r.questions.map((q, n) => <div key={n}>
      <Field label={'Question ' + (n + 1) + ' mark (out of ' + q.marks + ')'}><Input name={'mark' + n} type="number" min="0" max={q.marks} step=".5" required defaultValue={r.review[n]?.mark} /></Field>
      <Field label="Feedback"><TextArea name={'feedback' + n} /></Field></div>)}<Button data-track="assessment.release" type="submit" disabled={change.isPending}>Release marks</Button></form></Card>}
    {(change.error || pdf.error) && <ErrorState error={change.error || pdf.error} />}
  </>;
}
