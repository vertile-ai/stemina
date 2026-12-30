import type { AssessmentQuestion, Figure } from '@app/shared';
export { downloadWorksheet } from './index.js';
export function downloadHomework(record: { assessmentType?: 'homework' | 'test' | 'exam'; title: string; due: string | null; questions: AssessmentQuestion[] }, render: (text: string) => Promise<HTMLElement>, figure?: (value: Figure) => HTMLElement): Promise<void>;
