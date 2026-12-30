import { defineLesson } from '../../../src/define';
import { text, example, check, summary } from '../../../src/l';

export default defineLesson({
  slug: 'sample-chemistry', concept: 'DEMO3', title: 'Counting particles', minutes: 2,
  summary: 'Calculate amount in moles and check the unit.',
  sections: [
    text('The relationship', 'Use concentration × volume to find amount in moles.'),
    text('Units', 'For this example, choose input units that give mol.'),
    example('Multiply', 'The two factors are 5 and 4. Find the product.',
      [['5 × 4 = 20', 'Multiply the two factors.']], '20 mol'),
    check('Check the unit', 'Which unit fits this result?', ['mol/L', 'mol'], 1, 'We are measuring amount in moles.'),
    summary(['Use concentration × volume.', 'Report the result in mol.']),
  ],
});
