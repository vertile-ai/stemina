// What the content webview (Doc.tsx) shows. Plain JSON: it crosses the native-to-webview bridge as props.
import type { Figure, LessonSection, MinaAnswerResult, MinaTurn, StepResult } from '@app/shared';

export type Tile = { text: string; figure?: Figure };

export type Doc =
  /** A practice question: stem, display equation, figure and answer tiles. */
  | {
      kind: 'question';
      /** Set when one view shows a run of docs (Arena rounds, set feedback): the page posts 'ready' with it once this doc is laid out. */
      key?: string;
      stem: string;
      /** The screen shows the question's marks, so a trailing "(2 marks)" in the stem is dropped. */
      marksShown?: boolean;
      equation: string | null;
      figure?: Figure;
      tiles?: Tile[];
      /** Hints asked for so far, under the question. */
      hints?: string[];
      pick: number | null;
      /** Set once marked: the right tile (null when the question had no tiles). */
      marked: { correctIndex: number | null } | null;
      disabled: boolean;
    }
  /** A lesson section; a check carries its answer state. */
  | { kind: 'section'; section: LessonSection; check?: { choice: number; answer?: number; correct?: boolean; pending?: boolean } }
  /** The result panel's body: feedback, marking steps, notes, the answer (null when the tiles or the working show it)
   *  and the worked solution. */
  | { kind: 'feedback'; key?: string; feedback: string; steps: StepResult[]; notes: string[]; answer: string | null; solution: string | null }
  /** A short piece of Markdown + maths in a native screen. */
  | { kind: 'rich'; text: string; size?: number; tone?: 'ink' | 'ink2' | 'muted' }
  /** Ask Mina's whole transcript in one view; the screen (app/mina.tsx) owns the state and answers MinaActions. */
  | { kind: 'mina'; key: string; items: MinaItem[]; progress: MinaProgress; busy: boolean };

export type MinaItem = { from: 'me'; text: string; files: string[] } | { from: 'mina'; turn: MinaTurn };

/** How far the learner is through each block, keyed by `${messageId}:${blockIndex}`. */
export type MinaProgress = {
  /** Worked example steps shown. */
  steps: Record<string, number>;
  /** Quick check option sent. */
  checks: Record<string, number>;
  /** Question option picked. */
  picks: Record<string, number>;
  /** Questions being marked. */
  marking: Record<string, true>;
  results: Record<string, MinaAnswerResult>;
  /** A failed mark, in the server's words. */
  errors: Record<string, string>;
};

/** From the transcript page to the screen. */
export type MinaAction =
  | { a: 'step'; key: string }
  | { a: 'check'; key: string; option: number; text: string }
  | { a: 'pick'; key: string; option: number }
  | { a: 'mark'; key: string; id: string; choice: number }
  | { a: 'send'; text: string };

/** The theme colours the webview needs, as CSS custom properties without the `--color-` prefix. */
export type DocColors = Record<string, string>;
