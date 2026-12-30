import type { Assessment, AssessmentQuestion, AssessmentMark, AssessmentAnswer } from '@app/shared';
export function field(value: unknown, max?: number): string;
export function assessmentSettings(value: object): Pick<Assessment, 'assessmentType' | 'reviewMode'>;
export function readQuestions(value: unknown): AssessmentQuestion[];
export function publicQuestion(value: AssessmentQuestion): AssessmentQuestion;
export function hasAnswer(value: AssessmentAnswer & {files: unknown[]}): boolean;
export function autoMark(q: AssessmentQuestion, a: AssessmentAnswer): number | null;
export function readAnswer(q: AssessmentQuestion, a: AssessmentAnswer, value: object): void;
export function readReview(c: Assessment, value: unknown, partial: false): AssessmentMark[];
