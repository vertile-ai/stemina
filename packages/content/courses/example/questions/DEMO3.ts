import { defineQuestions } from '../../../src/define';
import { mcq } from '../../../src/q';

export default defineQuestions('DEMO3', [
  mcq({
    slug: 'units', d: 1, stem: 'Which unit could describe amount in moles?',
    options: ['mol', 'mol/L', 'L', 'K'], answer: 0,
    hints: ['Consider the unit of the product.'], why: {},
    solution: 'The result of concentration × volume can be given in mol.',
  }),
  ...[2, 3, 4, 5, 6].map((n) => mcq({
    slug: 'product-' + n, arena: true, d: 1,
    stem: 'For amount in moles, use concentration × volume. The factors are ' + n + ' and 6. What is the product?',
    options: [n + 6, n * 6, n * 6 + 1, n * 6 - 1].map(String), answer: 1,
    why: {}, hints: ['Multiply the factors.'], solution: n + ' × 6 = ' + n * 6 + ' mol.',
  })),
]);
