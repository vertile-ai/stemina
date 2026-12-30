import type { Figure } from '../content';
export type AssessmentKind = 'homework' | 'test' | 'exam';
export type ReviewMode = 'immediate' | 'final';

export interface AssessmentQuestion {
  kind: 'choice' | 'multi' | 'short' | 'extended' | 'math';
  prompt: string;
  figure?: Figure;
  optionFigures?: Figure[];
  bankId?: string;
  marks: number;
  options: string[];
  correct?: number[];
  answer?: string;
  solution?: string;
}
export interface AssessmentAnswer {
  text: string;
  selected?: number[];
  locked?: boolean;
}
export interface AssessmentMark { mark: number; feedback: string; auto?: boolean }
export interface Assessment {
  title: string;
  due: string | null;
  assessmentType: AssessmentKind;
  reviewMode: ReviewMode;
  status: 'Assigned' | 'Submitted' | 'Reviewed';
  questions: AssessmentQuestion[];
  answers: AssessmentAnswer[];
  review: (AssessmentMark | null)[];
  reminder?: { due: string; text: string; date: string };
}
export interface AssessmentList {
  students: { id: string; name: string }[];
  items: { id: string; title: string; due: string | null; status: Assessment['status']; assessmentType: AssessmentKind; reminder?: string }[];
}
