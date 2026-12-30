import { Minus, Plus } from 'lucide-react';
import { QUESTIONS } from '../faq';
import { Section } from '../ui';


export default function Faq() {
  return (
    <Section id="faq" title="Questions">
      <div className="mt-5 max-w-[760px] border-t border-line">
        {QUESTIONS.map(([question, answer], i) => (
          <details key={question} open={i === 0} className="group border-b border-line">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-md font-semibold [&::-webkit-details-marker]:hidden">
              {question}
              <Plus aria-hidden size={18} className="mt-1 shrink-0 text-muted group-open:hidden" />
              <Minus aria-hidden size={18} className="mt-1 hidden shrink-0 text-muted group-open:block" />
            </summary>
            <p className="max-w-[680px] pb-5 text-ink-2">{answer}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
