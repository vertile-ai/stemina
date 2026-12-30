'use dom';
// The content webview: lesson and question text through @app/content-ui (Markdown, KaTeX + mhchem, figures), with a
// question's answer tiles and a lesson check's options, so a screen needs one webview. Native code around it owns
// the state; this side reports its height, taps and links as plain webview messages (post below), never as DOM
// component actions: an action's result is sent back into the page, and when the screen is closing that send hits a
// webview that is already gone ("Unable to find the 'DomWebView' view").
import { Figure, Note, Rich } from '@app/content-ui';
import type { DOMProps } from 'expo/dom';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import './fonts.css';
import './doc.css';
import { Cross, Tick } from './glyphs';
import { paragraphLayout, solutionLayout, stemLayout } from './layout';
import { plainChem } from './plainChem';
import { Transcript } from './Transcript';
import type { Doc as DocData, DocColors, MinaAction, Tile as TileData } from './types';

const LETTERS = 'ABCDEF';

type Props = {
  doc: DocData;
  colors: DocColors;
  dark: boolean;
  /** Dynamic Type: the body size is 16 × scale. */
  scale: number;
  dom?: DOMProps;
  /** On Expo web the document renders inline, with no native WebView to post to. */
  onWebMessage?: (message: DocMessage) => void;
};

/** To the native side (index.tsx): { t: 'height' | 'pick' | 'link' | 'ready' | 'mina', v }. */
export type DocMessage = { t: 'height'; v: number } | { t: 'pick'; v: number } | { t: 'link'; v: string } | { t: 'ready'; v: string } | { t: 'mina'; v: MinaAction };
const postNative = (m: DocMessage) => (window as unknown as { ReactNativeWebView?: { postMessage(s: string): void } }).ReactNativeWebView?.postMessage(JSON.stringify({ type: 'stemina', data: m }));
const Post = createContext(postNative);

export default function Doc({ doc, colors, dark, scale, onWebMessage: post = postNative }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const report = useRef(() => {});

  // Theme and type size before the first paint, so nothing flashes in the wrong colours.
  useLayoutEffect(() => {
    // Only the self-sizing WebView needs a block root. Expo web shares this stylesheet with the flex app shell.
    if ('ReactNativeWebView' in window) document.getElementById('root')!.style.display = 'block';
    const s = document.documentElement.style;
    for (const [k, v] of Object.entries(colors)) s.setProperty(`--color-${k}`, v);
    s.colorScheme = dark ? 'dark' : 'light';
    s.fontSize = `${16 * scale}px`;
  }, [colors, dark, scale]);

  useEffect(() => {
    const el = root.current!;
    let last = -1;
    report.current = () => {
      // A table wider than the page becomes one record per row (no sideways scrolling); a paragraph opening with a
      // bold term starts a new idea. Both run once per element: a stacked table is gone, a marked paragraph stays.
      for (const t of el.querySelectorAll<HTMLTableElement>('.rich table')) if (t.scrollWidth > t.clientWidth + 1) t.replaceWith(restack(t));
      for (const p of el.querySelectorAll<HTMLElement>('.lesson-body > p:not(.idea)')) if (p.firstChild?.nodeName === 'STRONG') p.classList.add('idea');
      // Maths wraps between its parts (content-ui mathRows.ts). A part wider than the page (a long fraction at large
      // text sizes) shrinks to fit, to 70% at most; past that it scrolls sideways instead of being cut off.
      const edge = el.getBoundingClientRect().right + 1;
      // Judged afresh each pass: a formula too wide in a table cell may fit once the table is stacked.
      for (const m of el.querySelectorAll<HTMLElement>('.katex.wide')) {
        m.classList.remove('wide');
        m.style.fontSize = '';
      }
      for (const b of el.querySelectorAll<HTMLElement>('.katex:not(.wide) .katex-base')) if (b.getBoundingClientRect().right > edge && !b.closest('.katex-display')) b.closest('.katex')?.classList.add('wide');
      for (const m of el.querySelectorAll<HTMLElement>('.katex-display > .katex, .katex.wide')) {
        m.style.fontSize = '';
        const box = m.classList.contains('wide') ? m : m.querySelector<HTMLElement>('.katex-html')!;
        // A display formula's "= …" part, and an equation in a list of them, stays on one line when 70% type or more is
        // enough for it.
        const parts = m.classList.contains('wide') ? [] : [...m.querySelectorAll<HTMLElement>('.katex-group')].filter((g) => [...g.children].slice(1).every((c) => !c.querySelector('.mrel')));
        const rights = [...m.querySelectorAll<HTMLElement>('.katex-rows .katex-rhs')];
        for (const g of [...parts, ...rights]) g.style.flexWrap = 'nowrap';
        const width = (g: Element) => [...g.children].reduce((w, c) => w + c.getBoundingClientRect().width, 0);
        const left = Math.max(0, ...rights.map((g) => g.previousElementSibling!.getBoundingClientRect().width));
        const need = Math.max(0, ...parts.map(width), ...rights.map((g) => left + width(g)));
        const fit = (box.clientWidth - 1) / need;
        if (fit < 0.7) for (const g of [...parts, ...rights]) g.style.flexWrap = '';
        else if (fit < 1) m.style.fontSize = `${parseFloat(getComputedStyle(m).fontSize) * fit}px`;
        if (box.scrollWidth > box.clientWidth + 1) m.style.fontSize = `${parseFloat(getComputedStyle(m).fontSize) * Math.max(0.7, (box.clientWidth - 1) / box.scrollWidth)}px`;
      }
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h !== last) {
        last = h;
        post({ t: 'height', v: h });
      }
    };
    const ro = new ResizeObserver(() => report.current());
    ro.observe(el);
    // KaTeX's fonts are data URIs, but decoding still lands after the first layout.
    void document.fonts.ready.then(() => report.current());
    return () => ro.disconnect();
  }, [post]);

  // A new lesson section may keep the page's height, so the measuring pass runs for every doc.
  useLayoutEffect(() => report.current(), [doc]);

  // A keyed doc says when it is laid out (the Arena swaps docs in one view), always after its height went out.
  const first = useRef(true);
  const key = doc.kind === 'question' || doc.kind === 'feedback' || doc.kind === 'mina' ? doc.key : undefined;
  useLayoutEffect(() => {
    if (!key) return;
    let live = true;
    const fonts = first.current ? document.fonts.ready : Promise.resolve();
    first.current = false;
    void fonts.then(() =>
      requestAnimationFrame(() => {
        if (!live) return;
        report.current();
        post({ t: 'ready', v: key });
      }),
    );
    return () => { live = false; };
  }, [doc, key, post]);

  // Links open in the system browser, never inside this webview.
  const click = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    e.preventDefault();
    if (/^https?:/i.test(a.href)) post({ t: 'link', v: a.href });
  };

  return (
    <div ref={root} className="doc" onClick={click}>
      <Post value={post}>
        {doc.kind === 'question' && <Question doc={doc} />}
        {doc.kind === 'section' && <Section doc={doc} />}
      </Post>
      {doc.kind === 'feedback' && <Feedback key={doc.key} doc={doc} />}
      {doc.kind === 'mina' && <Transcript doc={doc} act={(action) => post({ t: 'mina', v: action })} />}
      {doc.kind === 'rich' && (
        <div className={`tone-${doc.tone ?? 'ink'}`} style={doc.size ? { fontSize: `${doc.size / 16}rem` } : undefined}>
          <Rich text={doc.text} />
        </div>
      )}
    </div>
  );
}


/** The picked tile follows a tap at once; the native side confirms it through props. */
function usePick(pick: number | null) {
  const post = useContext(Post);
  const [local, setLocal] = useState(pick);
  useEffect(() => setLocal(pick), [pick]);
  return [local, (i: number) => (setLocal(i), post({ t: 'pick', v: i }))] as const;
}

function Question({ doc }: { doc: Extract<DocData, { kind: 'question' }> }) {
  const [pick, setPick] = usePick(doc.pick);
  return (
    <div className="stack">
      <Stem stem={plainChem(doc.stem)} marksShown={!!doc.marksShown} />
      {doc.equation && (
        <div className="box center">
          <Rich text={plainChem(doc.equation)} inline />
        </div>
      )}
      {doc.figure && (
        <div className="box figure">
          <Figure figure={doc.figure} />
        </div>
      )}
      {/* One column, figures too: two across shrinks a figure's labels below reading size. */}
      {doc.tiles && (
        <div role="radiogroup" aria-label="Answer choices" className="tiles">
          {doc.tiles.map((t, i) => (
            <Tile key={i} index={i} tile={t} selected={pick === i} correctIndex={doc.marked?.correctIndex ?? null} marked={!!doc.marked} disabled={doc.disabled} onPick={() => setPick(i)} />
          ))}
        </div>
      )}
      {doc.hints?.map((h, i) => (
        <div key={i} className="hint">
          <span className="eyebrow">Hint {i + 1}</span>
          <Rich text={h} inline />
        </div>
      ))}
    </div>
  );
}

/** A short stem reads as one bold line. A longer one gives its setting in regular weight and the ask on its own; parts
 *  hang their letter in a column with the marks beside them (layout.ts). */
function Stem({ stem, marksShown }: { stem: string; marksShown: boolean }) {
  const l = stemLayout(stem, marksShown);
  if (l.kind === 'plain') return <Rich text={l.text} className="stem" />;
  if (l.kind === 'ask')
    return (
      <div className="stem-long">
        <Rich text={l.setting} className="stem-setting" />
        <Rich text={l.ask} className="stem-ask" />
      </div>
    );
  return (
    <div className="stem-long">
      {l.blocks.map((b, i) =>
        'shared' in b ? (
          <Rich key={i} text={b.shared} className="stem-setting" />
        ) : (
          <div key={i} className="part">
            <span className="part-l">({b.letter})</span>
            <div>
              <Rich text={b.text} className="stem-setting" />
              {b.marks && <p className="part-m">{b.marks}</p>}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

/** A wide table with up to three data rows (a row of values per quantity) turns on its side, so each quantity is a
 *  column; still too wide, the next pass stacks it. Any other wide table becomes records: the row's first cell as its
 *  heading, then "column header  value" pairs. */
function restack(t: HTMLTableElement): HTMLElement {
  const rows = [...t.rows].map((r) => [...r.cells]);
  if (rows.length <= 4 && rows[0].length > rows.length + 1 && rows.every((r) => r.length === rows[0].length)) {
    const side = document.createElement('table');
    rows[0].forEach((_, j) => {
      const tr = (j === 0 ? side.createTHead() : side.tBodies[0] ?? side.createTBody()).insertRow();
      for (const r of rows) {
        const c = document.createElement(j === 0 ? 'th' : 'td');
        c.innerHTML = r[j].innerHTML;
        tr.append(c);
      }
    });
    return side;
  }
  return records(t);
}

function records(t: HTMLTableElement): HTMLElement {
  const make = (tag: string, cls?: string, html?: string) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const filled = (c: Element) => !!c.textContent?.trim();
  const heads = [...t.querySelectorAll('thead th')];
  const list = make('div', 'records');
  const rows = [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children]);
  // Rows that share a first cell ("4" electron domains, three times) are told apart by the second: it joins the heading.
  const names = rows.map((r) => r[0]?.textContent?.trim());
  const two = new Set(names).size < names.length && !!heads[1] && rows.every((r) => r[1] && filled(r[0]) && filled(r[1]));
  list.setAttribute('role', 'list');
  for (const [first, ...rest] of rows) {
    const rec = make('div', 'record');
    rec.setAttribute('role', 'listitem');
    if (first && filled(first)) {
      const h = make('p', 'record-h');
      // A bare number ("2"), or a short value under a symbol ("negative" under ΔH), means nothing alone: its column
      // header goes first.
      const bare = /^[\d\s.,−–-]+$/.test(first.textContent!) || (first.textContent!.trim().length <= 12 && !!heads[0]?.querySelector('.katex'));
      if (bare && heads[0] && filled(heads[0])) h.append(make('span', 'record-k', heads[0].innerHTML), ' ');
      h.append(make('span', undefined, first.innerHTML));
      if (two) h.append(' · ', make('span', 'record-k', heads[1].innerHTML), ' ', make('span', undefined, rest[0].innerHTML));
      rec.append(h);
    }
    const dl = make('dl');
    rest.forEach((c, i) => {
      if (!filled(c) || (two && i === 0)) return;
      const head = heads[i + 1];
      if (head && filled(head)) dl.append(make('dt', undefined, head.innerHTML), make('dd', undefined, c.innerHTML));
      else dl.append(make('dd', 'full', c.innerHTML));
    });
    if (dl.childElementCount) rec.append(dl);
    list.append(rec);
  }
  return list;
}

function Tile({ index, tile, selected, marked, correctIndex, disabled, onPick }: { index: number; tile: TileData; selected: boolean; marked: boolean; correctIndex: number | null; disabled: boolean; onPick: () => void }) {
  const good = marked && correctIndex === index;
  const bad = marked && selected && !good;
  const state = good ? 'good' : bad ? 'bad' : selected ? 'on' : marked ? 'faded' : '';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      aria-label={tile.figure ? `${LETTERS[index]}: ${tile.figure.alt}` : undefined}
      onClick={() => !disabled && onPick()}
      className={`tile ${tile.figure ? 'fig' : ''} ${state}`}
    >
      <span aria-hidden className="key">
        {good ? <Tick /> : bad ? <Cross /> : LETTERS[index]}
      </span>
      {tile.figure ? (
        <>
          <Figure figure={tile.figure} compact className="mx-auto" />
          {/* The description gives the answer away, so it shows only once marked. */}
          {marked && (
            <span className="tile-note">
              <Rich text={plainChem(tile.text)} inline />
            </span>
          )}
        </>
      ) : (
        <span className="tile-text">
          <Rich text={plainChem(tile.text)} inline />
        </span>
      )}
      {good && <span className="sr">, correct answer</span>}
      {bad && <span className="sr">, your answer, incorrect</span>}
    </button>
  );
}

function Section({ doc }: { doc: Extract<DocData, { kind: 'section' }> }) {
  const s = doc.section;
  if (s.kind === 'text')
    return (
      <div className="stack">
        <Rich text={paragraphLayout(s.body)} className="tone-ink2 lesson-body" />
        {s.figure && (
          <div className="box figure">
            <Figure figure={s.figure} />
          </div>
        )}
      </div>
    );
  if (s.kind === 'example')
    return (
      <div className="stack">
        <div className="box problem">
          <Rich text={s.problem} />
        </div>
        <ol className="steps">
          {s.steps.map((st, i) => (
            <li key={i}>
              <span aria-hidden className="num">
                {i + 1}
              </span>
              <div className="step-body">
                <span className="sr">Step {i + 1}: </span>
                <Rich text={st.text} />
                {st.why && (
                  <p className="why">
                    <span className="sr">Why: </span>
                    <Rich inline text={st.why} />
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        <div className="answer">
          <span className="eyebrow">Answer</span>
          <Rich text={s.answer} className="strong" />
        </div>
      </div>
    );
  if (s.kind === 'check') return <Check section={s} state={doc.check} />;
  return (
    <div className="stack">
      <ul className="points" aria-label="Key ideas">
        {s.points.map((p, i) => (
          <li key={i}>
            <span className="dot good">
              <Tick />
            </span>
            <Rich inline text={p} />
          </li>
        ))}
      </ul>
      {s.mistakes && s.mistakes.length > 0 && (
        <div className="box">
          <h3 className="mistakes-h">Common mistakes</h3>
          <ul className="mistakes" aria-label="Common mistakes">
            {s.mistakes.map((m, i) => (
              <li key={i}>
                <span className="dot bad">
                  <Cross />
                </span>
                <Rich inline text={m} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Check({ section, state }: { section: Extract<DocData, { kind: 'section' }>['section'] & { kind: 'check' }; state?: Extract<DocData, { kind: 'section' }>['check'] }) {
  const [pick, setPick] = usePick(state?.choice ?? null);
  const marked = state?.answer != null;
  return (
    <div className="stack">
      <Rich text={section.question} />
      <div role="radiogroup" aria-label="Answer options" className="tiles">
        {section.options.map((o, i) => (
          <Tile
            key={i}
            index={i}
            tile={{ text: o }}
            selected={pick === i}
            marked={marked}
            correctIndex={state?.answer ?? null}
            disabled={marked || !!state?.pending}
            onPick={() => setPick(i)}
          />
        ))}
      </div>
      {marked && (
        <div className="box" aria-live="polite">
          <p className={`verdict ${state!.correct ? 'good' : 'bad'}`}>
            <span className="dot">{state!.correct ? <Tick /> : <Cross />}</span>
            {state!.correct ? 'Correct' : `Not quite: the answer is ${LETTERS[state!.answer!]}`}
          </p>
          <Rich text={paragraphLayout(section.explain)} className="explain tone-ink2" />
        </div>
      )}
    </div>
  );
}

function Feedback({ doc }: { doc: Extract<DocData, { kind: 'feedback' }> }) {
  return (
    <div className="stack tight">
      {doc.feedback && (
        <p className="tone-ink2">
          <Rich text={doc.feedback} inline />
        </p>
      )}
      {doc.steps.length > 0 && (
        <ul aria-label="Marking" className="marking">
          {doc.steps.map((s, i) => {
            const full = s.awarded >= s.marks;
            return (
              <li key={i}>
                <span className={`dot ${full ? 'good' : 'bad'}`} role="img" aria-label={`${s.awarded} of ${s.marks} ${s.marks === 1 ? 'mark' : 'marks'}`}>
                  {full ? <Tick /> : <Cross />}
                </span>
                <span>
                  <Note text={s.text} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {doc.notes.map((n) => (
        <p key={n} className="small tone-ink2">
          {n}
        </p>
      ))}
      {(doc.answer || doc.solution) && (
        <div className="box">
          {doc.answer && (
            <p className="answer-line">
              <span className="label">Answer</span>
              <Rich text={doc.answer} inline />
            </p>
          )}
          {doc.solution && (
            <details className="solution">
              <summary>Worked solution</summary>
              <Rich text={solutionLayout(doc.solution)} className="small tone-ink2" />
            </details>
          )}
        </div>
      )}
    </div>
  );
}
