// The questions on the sources page. Faq.tsx shows them; head.ts repeats them as FAQPage structured data.
export const QUESTIONS: [question: string, answer: string][] = [
  [
    'Is this my real ATAR?',
    'No. It is an estimate from past years’ scaling. Your ATAR is set by this year’s cohort and issued by your state’s admissions centre.',
  ],
  [
    'Why is my scaled mark lower than my mark?',
    'They measure different things. Your mark is set against the course’s standards. A scaled mark places you among all students, as if everyone had taken the course, and the average scaled mark across the state is about 25 out of 50.',
  ],
  [
    'Do some subjects always scale up?',
    'Scaling is recalculated every year from how each subject’s students went in their other subjects. Subjects with strong cohorts tend to scale well year after year, but a high place in any subject beats a low place in one that scales well.',
  ],
  [
    'Does my school affect my ATAR?',
    'No. The ATAR is calculated from your own results. Your school, postcode and gender are not part of it.',
  ],
  [
    'Why is there no scaling table for SACE?',
    'SATAC does not publish scaled scores for individual subjects. It publishes only the table that turns a university aggregate into an ATAR. Your own scaled scores are on your Tertiary Entrance Statement, which is what the SACE calculator uses.',
  ],
  [
    'Why do WA and Tasmania ask for different things?',
    'Each calculator starts from what that state publishes. TISC in WA does not publish how a mark becomes a scaled score, so you enter the scaled scores from your results. TASC in Tasmania publishes the range of course scores each award earned, so an award gives a range of ATARs until you enter your exact course scores.',
  ],
  [
    'How accurate is the estimate?',
    'Admissions centres publish scaling at a handful of points, so marks in between are read off a straight line. Expect the estimate to move by a few tenths of an ATAR point, and by more below an ATAR of 50, where the tables stop.',
  ],
];
