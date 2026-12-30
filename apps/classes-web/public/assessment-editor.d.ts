import type { AssessmentQuestion } from '@app/shared';
export function createQuestionEditor(render: (text: string) => Promise<HTMLElement>): HTMLFieldSetElement;
export function readQuestions(form: HTMLElement): AssessmentQuestion[];
export function assessmentFields(): string;
