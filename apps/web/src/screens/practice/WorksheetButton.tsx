import { type QuestionView } from '@app/shared';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Button, Icon } from '../../ui';

export function WorksheetButton({ title, courseId, conceptId, sessionId }: { title: string; courseId?: string; conceptId?: string; sessionId?: string }) {
  const download = useMutation({ mutationFn: async () => {
    const query = new URLSearchParams();
    if (courseId) query.set('course', courseId);
    if (conceptId) query.set('concept', conceptId);
    if (sessionId) query.set('session', sessionId);
    const [questions, { exportQuestions }] = await Promise.all([
      api<QuestionView[]>('/api/practice/worksheet?' + query), import('./exportQuestions'),
    ]);
    await exportQuestions(title, questions);
  } });
  return <div>
    <Button data-track="practice.pdf" variant="secondary" size={conceptId || sessionId ? 'sm' : 'md'} aria-label={'Download PDF for ' + title}
      title={'Download PDF for ' + title} disabled={download.isPending} onClick={() => download.mutate()}>
      <Icon name={download.isPending ? 'hourglass_top' : 'download'} className="text-18" />
      {!conceptId && !sessionId && (download.isPending ? 'Preparing PDF…' : 'Download PDF')}
    </Button>
    {download.error && <span role="alert">Could not download PDF. Try again.</span>}
  </div>;
}
