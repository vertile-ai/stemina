// Thumbs up / down on a question once its answer is shown (Feedback in Session.tsx). Data: POST /api/practice/feedback.
// A down vote is saved at once, then a dialog asks why; Skip or Esc keeps just the vote.
import { QUESTION_FEEDBACK_COMMENT_MAX, QUESTION_FEEDBACK_REASONS, type QuestionFeedbackInput, type QuestionFeedbackReason, type QuestionFeedbackResult, type QuestionVote as Vote } from '@app/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { Button, Chip, Field, Icon, IconButton, ReactionButton, TextArea, cx } from '../../ui';

export function QuestionVote({ questionId, sessionId, initial, className }: { questionId: string; sessionId: string; initial: Vote | null; className?: string }) {
  const [vote, setVote] = useState<Vote | null>(initial);
  const [asking, setAsking] = useState(false);
  const [thanks, setThanks] = useState(false);
  const save = useMutation({
    mutationFn: (body: Omit<QuestionFeedbackInput, 'questionId' | 'sessionId'>) => api<QuestionFeedbackResult>('/api/practice/feedback', { body: { questionId, sessionId, ...body } }),
    onSuccess: (r) => setVote(r.vote),
  });
  const choose = (v: Vote) => {
    if (v === vote) return;
    setThanks(false);
    save.mutate({ vote: v });
    if (v === 'down') setAsking(true);
  };
  return (
    <div className={cx('flex flex-none items-center gap-2', className)}>
      <span role="status" className="text-14 text-muted">
        {save.error ? <span className="text-weak">{(save.error as Error).message}</span> : thanks ? 'Thanks — noted' : null}
      </span>
      <ReactionButton data-track="vote.up" icon="thumb_up" label="Good question" pressed={vote === 'up'} onClick={() => choose('up')} />
      <ReactionButton data-track="vote.down" icon="thumb_down" label="Report a problem with this question" pressed={vote === 'down'} onClick={() => choose('down')} />
      <ReasonDialog
        open={asking}
        sending={save.isPending}
        onClose={() => setAsking(false)}
        onSend={(reasons, comment) =>
          save.mutate(
            { vote: 'down', reasons, comment: comment || undefined },
            {
              onSuccess: () => {
                setAsking(false);
                setThanks(true);
              },
            },
          )
        }
      />
    </div>
  );
}

function ReasonDialog({ open, sending, onClose, onSend }: { open: boolean; sending: boolean; onClose: () => void; onSend: (reasons: QuestionFeedbackReason[], comment: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reasons, setReasons] = useState<QuestionFeedbackReason[]>([]);
  const [comment, setComment] = useState('');
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setReasons([]);
      setComment('');
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);
  const toggle = (code: QuestionFeedbackReason) => setReasons((xs) => (xs.includes(code) ? xs.filter((x) => x !== code) : [...xs, code]));
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="vote-h" className="m-auto box-border w-[min(520px,calc(100vw-32px))] rounded-16 border border-line-strong bg-surface p-0 text-ink backdrop:bg-bg/70">
      <form
        method="dialog"
        className="m-0 flex flex-col gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (reasons.length || comment.trim()) onSend(reasons, comment.trim());
        }}
      >
        <header className="flex items-center gap-3">
          <h2 id="vote-h" className="flex-1 font-sans text-16 font-semibold tracking-normal">
            Report a problem with this question
          </h2>
          <IconButton data-track="vote.close" tone="plain" icon="close" label="Close" onClick={onClose} className="size-10 text-muted hover:text-ink" />
        </header>
        <div role="group" aria-labelledby="vote-h" className="flex flex-wrap gap-2">
          {QUESTION_FEEDBACK_REASONS.map((r) => (
            <Chip track="vote.reason" key={r.code} selected={reasons.includes(r.code)} onToggle={() => toggle(r.code)}>
              {reasons.includes(r.code) && <Icon name="check" className="mr-1 text-18" />}
              {r.label}
            </Chip>
          ))}
        </div>
        <Field label="Comment" hint="(optional)">
          <TextArea rows={3} maxLength={QUESTION_FEEDBACK_COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-3">
          <Button data-track="vote.skip" variant="quiet" onClick={onClose}>
            Skip
          </Button>
          <Button data-track="vote.send" type="submit" disabled={sending || (!reasons.length && !comment.trim())}>
            Send
          </Button>
        </div>
      </form>
    </dialog>
  );
}
