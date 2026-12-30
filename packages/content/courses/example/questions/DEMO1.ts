import { defineQuestions } from '../../../src/define';
import { mcq } from '../../../src/q';

export default defineQuestions('DEMO1', [
  mcq({
    slug: 'units', d: 1, stem: 'Which unit could describe area?',
    options: ['cm²', 'cm', 'cm³', 'kg'], answer: 0,
    hints: ['Consider the unit of the product.'], why: {},
    solution: 'The result of length × width can be given in cm².',
  }),
  ...[2, 3, 4, 5, 6].map((n) => mcq({
    slug: 'product-' + n, arena: true, d: 1,
    stem: 'For area, use length × width. The factors are ' + n + ' and 4. What is the product?',
    options: [n + 4, n * 4, n * 4 + 1, n * 4 - 1].map(String), answer: 1,
    why: {}, hints: ['Multiply the factors.'], solution: n + ' × 4 = ' + n * 4 + ' cm².',
  })),
]);
