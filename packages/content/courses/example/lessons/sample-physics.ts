import { defineLesson } from '../../../src/define';
import { text, example, check, summary } from '../../../src/l';

export default defineLesson({
  slug: 'sample-physics', concept: 'DEMO2', title: 'Steady travel', minutes: 2,
  summary: 'Calculate distance and check the unit.',
  sections: [
    text('The relationship', 'Use speed × time to find distance.'),
    text('Units', 'For this example, choose input units that give m.'),
    example('Multiply', 'The two factors are 4 and 4. Find the product.',
      [['4 × 4 = 16', 'Multiply the two factors.']], '16 m'),
    check('Check the unit', 'Which unit fits this result?', ['m/s', 'm'], 1, 'We are measuring distance.'),
    summary(['Use speed × time.', 'Report the result in m.']),
  ],
});
