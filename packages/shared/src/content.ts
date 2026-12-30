// Shapes of the teaching content and question bank, shared by /content (authoring), the loader, the server and the
// web app. Text is Markdown; maths and chemistry use KaTeX between $…$ (inline) or $$…$$ (display), with mhchem
// (\ce{N2 + 3H2 <=> 2NH3}).

export type LessonSection =
  /** `figure` (review R10): a graph or diagram drawn under the text (Figure, below). */
  | { kind: 'text'; title: string; body: string; figure?: Figure }
  /** A fully worked example: the problem, then numbered steps, each with its reasoning. */
  | { kind: 'example'; title: string; problem: string; steps: { text: string; why?: string }[]; answer: string }
  /** A quick check inside the lesson: one MCQ, answered in place, no marks. */
  | { kind: 'check'; title: string; question: string; options: string[]; answer: number; explain: string }
  /** Summary card at the end: key ideas and common mistakes. */
  | { kind: 'summary'; title: string; points: string[]; mistakes?: string[] };

/* ---------- figures (review R10) ---------- */

/** A theme colour of the design system; the web app maps each to a token so figures read in dark and light. */
export type FigTone = 'ink' | 'muted' | 'brand' | 'good' | 'weak' | 'cold';
export type FigPoint = [x: number, y: number];

/**
 * One mark of a figure, in the figure's data coordinates (y up). Sizes in `px` are screen pixels of the 320-wide
 * viewBox; `rx`/`ry` are data units. Text is plain (Unicode: θ, ², ⁻), never Markdown or TeX.
 */
export type FigItem =
  | { t: 'path'; pts: FigPoint[]; tone?: FigTone; dash?: boolean; w?: number; close?: boolean; fill?: boolean }
  | { t: 'arrow'; from: FigPoint; to: FigPoint; tone?: FigTone; dash?: boolean; w?: number }
  | { t: 'dot'; at: FigPoint; tone?: FigTone; open?: boolean; px?: number }
  | { t: 'ellipse'; at: FigPoint; rx: number; ry?: number; tone?: FigTone; dash?: boolean; fill?: boolean; w?: number }
  | { t: 'text'; at: FigPoint; text: string; tone?: FigTone; anchor?: 'start' | 'middle' | 'end'; dx?: number; dy?: number; small?: boolean }
  /** A numbered call-out (1, 2, 3 …) that a label question asks about, with an optional leader line to `to`. */
  | { t: 'marker'; at: FigPoint; n: number; to?: FigPoint };

/**
 * A diagram or graph drawn by the app (no image files): a sketch option, a vector or field-line diagram, a cell or
 * electrochemical-cell diagram to label. Built in content with packages/content/src/fig.ts.
 */
export interface Figure {
  /** What the figure shows, for screen readers (and the only text of a sketch option). */
  alt: string;
  /** The data window: x from x[0] to x[1], y from y[0] to y[1]. */
  x: [number, number];
  y: [number, number];
  /** viewBox height for a 320-wide viewBox (default 200). */
  h?: number;
  /** Draw axes through the origin (clamped to the window), with optional end labels. */
  axes?: { x?: string; y?: string } | true;
  items: FigItem[];
}

export type QuestionBody =
  | {
      kind: 'mcq';
      options: string[];
      answer: number;
      /** Why each wrong option is wrong, by option index ("You used moles directly…"). */
      whyWrong?: Record<string, string>;
      /** A figure shown under the stem. */
      figure?: Figure;
      /**
       * One figure per option, in option order: "select the correct sketch". Each option's text is then its figure's
       * description (read by screen readers, shown after marking), so it must not give the answer away by itself.
       */
      optionFigures?: Figure[];
    }
  | {
      kind: 'numeric';
      answer: number;
      /** Accept |given − answer| ≤ tolerance (absolute) or ≤ relTolerance × |answer|. */
      tolerance?: number;
      relTolerance?: number;
      unit?: string;
      /** Significant figures the final answer should be given to. Off by more than one costs a mark. */
      sigFigs?: number;
      /** Optional answer options for the phone: when present, the question is also shown as MCQ. */
      options?: string[];
      figure?: Figure;
    }
  | { kind: 'worked'; modelAnswer: string; figure?: Figure }
  /**
   * Label the diagram (review R10): the figure has numbered markers 1…n; for each the learner picks a term from
   * `terms` (the right ones plus distractors). One mark per marker. answer[i] is the index in `terms` for marker i + 1.
   */
  | { kind: 'label'; figure: Figure; terms: string[]; answer: number[] };

export type QuestionKind = QuestionBody['kind'];

/** One mark-bearing step of the marking scheme. `look` lists phrases or values that show the step in working. */
export interface MarkingStep {
  text: string; // 'Moles → concentration'
  marks: number;
  look?: string[];
}

export type AttemptResponse =
  | { kind: 'mcq'; choice: number; working?: string }
  | { kind: 'numeric'; value: number; unit?: string; working?: string; /** The answer as typed, for unit and significant-figure checks. */ raw?: string }
  | { kind: 'worked'; working: string }
  /** One term index per marker, in marker order (-1 = left blank). */
  | { kind: 'label'; choices: number[]; working?: string };

export interface StepResult {
  text: string;
  marks: number;
  awarded: number;
}
