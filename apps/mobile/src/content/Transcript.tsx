// Ask Mina's transcript inside the content webview (one view for the whole conversation, so maths and chemistry
// render as on the web and nothing reloads as it grows). The blocks follow apps/web/src/screens/mina/AskMina.tsx: the
// idea, a worked example revealed step by step (later blocks wait for its last step), a quick check whose option is
// sent as the learner's next message, and a question the server marks. The screen (app/mina.tsx) holds the state.
import { Rich } from '@app/content-ui';
import type { MinaBlock, MinaTurn } from '@app/shared';
import { useEffect, useState } from 'react';
import { Cross, Tick } from './glyphs';
import { plainChem } from './plainChem';
import type { Doc, MinaAction, MinaProgress } from './types';

type Mina = Extract<Doc, { kind: 'mina' }>;
type Act = (a: MinaAction) => void;

const LETTERS = 'ABCD';
const FOLLOW_UPS = ['Harder one', 'Another example'];

export function Transcript({ doc, act }: { doc: Mina; act: Act }) {
  const last = doc.items.findLast((x) => x.from === 'mina');
  return (
    <div className="chat">
      {doc.items.map((item, i) =>
        item.from === 'me' ? (
          <div key={i} className="me">
            <span className="sr">You: </span>
            {item.text}
            {item.files.map((f, j) => (
              <span key={j} className="me-file">
                {f}
              </span>
            ))}
          </div>
        ) : (
          <div key={i} className="turn">
            <span className="small tone-muted">AI answer</span>
            <Turn turn={item.turn} progress={doc.progress} busy={doc.busy} act={act} />
            <div className="turn-foot">
              {item === last &&
                FOLLOW_UPS.map((f) => (
                  <button key={f} type="button" className="chip" disabled={doc.busy} onClick={() => act({ a: 'send', text: f })}>
                    {f}
                  </button>
                ))}
              {item.turn.repCost > 0 && <span className="cost small tone-muted">−{item.turn.repCost} REP</span>}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

function Turn({ turn, progress, busy, act }: { turn: MinaTurn; progress: MinaProgress; busy: boolean; act: Act }) {
  const hasExample = turn.blocks.some((b) => b.type === 'example');
  const out = [];
  for (const [i, b] of turn.blocks.entries()) {
    const key = `${turn.messageId}:${i}`;
    if (b.type === 'idea')
      out.push(
        <section key={key} className="stack tight">
          {hasExample && <h3 className="eyebrow">The idea</h3>}
          <Rich text={plainChem(b.md)} />
        </section>,
      );
    else if (b.type === 'example') {
      const shown = progress.steps[key] ?? 1;
      out.push(<Example key={key} example={b} shown={shown} onNext={() => act({ a: 'step', key })} />);
      if (shown < b.steps.length) break;
    } else if (b.type === 'check') out.push(<Check key={key} check={b} picked={progress.checks[key]} busy={busy} onPick={(o) => act({ a: 'check', key, option: o, text: b.options[o] })} />);
    else out.push(<Question key={key} k={key} question={b} progress={progress} act={act} />);
  }
  return <>{out}</>;
}

function Example({ example: b, shown, onNext }: { example: Extract<MinaBlock, { type: 'example' }>; shown: number; onNext: () => void }) {
  return (
    <section className="box stack tight">
      <h3 className="eyebrow">Worked example</h3>
      <Rich text={plainChem(b.problem)} />
      {b.equation && (
        <div className="eq">
          <Rich text={plainChem(b.equation)} inline />
        </div>
      )}
      <ol className="steps" aria-label="Steps">
        {b.steps.slice(0, shown).map((s, i) => (
          <li key={i}>
            <span aria-hidden className="num">
              {i + 1}
            </span>
            <div className="step-body">
              <Rich text={plainChem(s.text)} inline />
              {s.why && (
                <p className="why">
                  <Rich text={plainChem(s.why)} inline />
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {shown >= b.steps.length ? (
        <p className="verdict good done">
          <span className="dot">
            <Tick />
          </span>
          <Rich text={plainChem(b.answer)} inline />
        </p>
      ) : (
        <button type="button" className="chip strong" onClick={onNext}>
          Next step
        </button>
      )}
    </section>
  );
}

function Check({ check: b, picked, busy, onPick }: { check: Extract<MinaBlock, { type: 'check' }>; picked: number | undefined; busy: boolean; onPick: (o: number) => void }) {
  const done = picked != null;
  return (
    <section className="stack tight">
      <h3 className="eyebrow">Quick check</h3>
      <Rich text={plainChem(b.prompt)} />
      <div role="group" aria-label="Quick check" className="chips">
        {b.options.map((o, i) => (
          <button key={i} type="button" aria-pressed={picked === i} disabled={done || busy} onClick={() => onPick(i)} className={`chip ${picked === i ? 'on' : done ? 'faded' : ''}`}>
            <Rich text={plainChem(o)} inline />
          </button>
        ))}
      </div>
    </section>
  );
}

function Question({ k, question: q, progress, act }: { k: string; question: Extract<MinaBlock, { type: 'question' }>; progress: MinaProgress; act: Act }) {
  const r = progress.results[k];
  const marking = !!progress.marking[k];
  // The pick follows a tap at once; the screen confirms it through props.
  const [pick, setPick] = useState<number | null>(progress.picks[k] ?? null);
  useEffect(() => setPick(progress.picks[k] ?? null), [progress.picks, k]);
  const disabled = !!r || marking;
  return (
    <section className="box card stack">
      <div className="row">
        <h3 className="eyebrow">Your turn</h3>
        <span className="small tone-muted">1 mark</span>
      </div>
      <Rich text={plainChem(q.stem)} className="stem" />
      <div role="radiogroup" aria-label="Answer choices" className="tiles">
        {q.options.map((o, i) => {
          const selected = pick === i;
          const good = !!r && r.answer === i;
          const bad = !!r && selected && !good;
          const state = good ? 'good' : bad ? 'bad' : selected ? 'on' : r ? 'faded' : '';
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={disabled}
              className={`tile ${state}`}
              onClick={() => {
                if (disabled) return;
                setPick(i);
                act({ a: 'pick', key: k, option: i });
              }}
            >
              <span aria-hidden className="key">
                {good ? <Tick /> : bad ? <Cross /> : LETTERS[i]}
              </span>
              <span className="tile-text">
                <Rich text={plainChem(o)} inline />
              </span>
              {good && <span className="sr">, correct answer</span>}
              {bad && <span className="sr">, your answer, incorrect</span>}
            </button>
          );
        })}
      </div>
      {!r && (
        <div className="row end">
          {progress.errors[k] && (
            <p role="alert" className="small err">
              {progress.errors[k]}
            </p>
          )}
          <button type="button" className="primary" disabled={pick == null || marking} onClick={() => pick != null && act({ a: 'mark', key: k, id: q.id, choice: pick })}>
            {marking ? 'Checking…' : 'Check'}
          </button>
        </div>
      )}
      <div aria-live="polite">
        {r && (
          <div className="result">
            <p className={`verdict ${r.correct ? 'good' : 'bad'}`}>
              <span className="dot">{r.correct ? <Tick /> : <Cross />}</span>
              {r.correct ? 'Correct' : 'Not quite'}
            </p>
            <Rich text={plainChem(r.explain)} className="small tone-ink2" />
          </div>
        )}
      </div>
    </section>
  );
}
