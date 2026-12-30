// Senior (Years 11–12) maths and science subjects of each state's certificate, with their official names. The
// learner's subject sets which exam date and which topic placements apply (packages/content/curriculum.ts).
import type { SeniorSystem } from './calendar';

export type SeniorSubjectId = string; // '<system>-<slug>', e.g. 'sace-methods'

export interface SeniorSubject {
  id: SeniorSubjectId;
  system: SeniorSystem;
  area: 'mathematics' | 'physics' | 'chemistry' | 'biology';
  /**
   * The same course across systems, so one system's placements can stand in for another's: maths from the most basic
   * course to the most advanced (HSC Extension 2 has no equivalent elsewhere); a science is its area.
   */
  level: SeniorLevel;
  name: string;
}

// Hyphenated, so the web icon-font check never takes them for Material Symbols names.
export type SeniorLevel = 'maths-foundation' | 'maths-general' | 'maths-methods' | 'maths-specialist' | 'maths-extension-2' | 'physics' | 'chemistry' | 'biology';

const sciences = (system: SeniorSystem): SeniorSubject[] => [
  { id: `${system}-physics`, system, area: 'physics', level: 'physics', name: 'Physics' },
  { id: `${system}-chemistry`, system, area: 'chemistry', level: 'chemistry', name: 'Chemistry' },
  { id: `${system}-biology`, system, area: 'biology', level: 'biology', name: 'Biology' },
];

const maths = (system: SeniorSystem, subjects: [string, string, SeniorLevel][]): SeniorSubject[] =>
  subjects.map(([slug, name, level]) => ({ id: `${system}-${slug}`, system, area: 'mathematics', level, name }));

export const SENIOR_SUBJECTS: SeniorSubject[] = [
  // https://www.sace.sa.edu.au/web/mathematics and /web/sciences (subject outlines)
  ...maths('sace', [['essential', 'Essential Mathematics', 'maths-foundation'], ['general', 'General Mathematics', 'maths-general'], ['methods', 'Mathematical Methods', 'maths-methods'], ['specialist', 'Specialist Mathematics', 'maths-specialist']]),
  ...sciences('sace'),
  // https://curriculum.nsw.edu.au (NESA syllabuses)
  ...maths('hsc', [['standard', 'Mathematics Standard', 'maths-general'], ['advanced', 'Mathematics Advanced', 'maths-methods'], ['ext1', 'Mathematics Extension 1', 'maths-specialist'], ['ext2', 'Mathematics Extension 2', 'maths-extension-2']]),
  ...sciences('hsc'),
  // https://www.vcaa.vic.edu.au (VCE study designs)
  ...maths('vce', [['foundation-maths', 'Foundation Mathematics', 'maths-foundation'], ['general', 'General Mathematics', 'maths-general'], ['methods', 'Mathematical Methods', 'maths-methods'], ['specialist', 'Specialist Mathematics', 'maths-specialist']]),
  ...sciences('vce'),
  // https://www.qcaa.qld.edu.au (QCE syllabuses)
  ...maths('qce', [['essential', 'Essential Mathematics', 'maths-foundation'], ['general', 'General Mathematics', 'maths-general'], ['methods', 'Mathematical Methods', 'maths-methods'], ['specialist', 'Specialist Mathematics', 'maths-specialist']]),
  ...sciences('qce'),
  // https://www.scsa.wa.edu.au (WACE courses)
  ...maths('wace', [['essentials', 'Mathematics Essentials', 'maths-foundation'], ['applications', 'Mathematics Applications', 'maths-general'], ['methods', 'Mathematics Methods', 'maths-methods'], ['specialist', 'Mathematics Specialist', 'maths-specialist']]),
  ...sciences('wace'),
  // https://www.tasc.tas.gov.au (TASC courses)
  ...maths('tce', [['general', 'General Mathematics', 'maths-general'], ['methods-foundation', 'Mathematics Methods – Foundation', 'maths-methods'], ['methods', 'Mathematics Methods', 'maths-methods'], ['specialist', 'Specialist Mathematics', 'maths-specialist']]),
  ...sciences('tce'),
  // https://www.bsss.act.edu.au (BSSS courses)
  ...maths('act', [['essential', 'Essential Mathematics', 'maths-foundation'], ['general', 'General Mathematics', 'maths-general'], ['methods', 'Mathematical Methods', 'maths-methods'], ['specialist', 'Specialist Mathematics', 'maths-specialist']]),
  ...sciences('act'),
];
