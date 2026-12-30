import { defineLesson } from '../../../src/define';
import { text, example, check, summary } from '../../../src/l';

export default defineLesson({
  slug: 'sample-biology', concept: 'DEMO4', title: 'Counting cells', minutes: 2,
  summary: 'Calculate total cell count and check the unit.',
  sections: [
    text('The relationship', 'Use cells per square × number of squares to find total cell count.'),
    text('Units', 'For this example, choose input units that give cells.'),
    example('Multiply', 'The two factors are 6 and 4. Find the product.',
      [['6 × 4 = 24', 'Multiply the two factors.']], '24 cells'),
    check('Check the unit', 'Which unit fits this result?', ['squares', 'cells'], 1, 'We are measuring total cell count.'),
    summary(['Use cells per square × number of squares.', 'Report the result in cells.']),
  ],
});
