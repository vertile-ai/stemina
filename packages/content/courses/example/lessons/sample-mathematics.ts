import { defineLesson } from '../../../src/define';
import { text, example, check, summary } from '../../../src/l';

export default defineLesson({
  slug: 'sample-mathematics', concept: 'DEMO1', title: 'Area of a rectangle', minutes: 2,
  summary: 'Calculate area and check the unit.',
  sections: [
    text('The relationship', 'Use length × width to find area.'),
    text('Units', 'For this example, choose input units that give cm².'),
    example('Multiply', 'The two factors are 3 and 4. Find the product.',
      [['3 × 4 = 12', 'Multiply the two factors.']], '12 cm²'),
    check('Check the unit', 'Which unit fits this result?', ['cm', 'cm²'], 1, 'We are measuring area.'),
    summary(['Use length × width.', 'Report the result in cm².']),
  ],
});
