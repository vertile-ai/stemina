import { defineQuestions } from '../../../src/define';
import { mcq } from '../../../src/q';

export default defineQuestions('DEMO4', [
  mcq({
    slug: 'units', d: 1, stem: 'Which unit could describe total cell count?',
    options: ['cells', 'squares', 'litres', 'seconds'], answer: 0,
    hints: ['Consider the unit of the product.'], why: {},
    solution: 'The result of cells per square × number of squares can be given in cells.',
  }),
  ...[2, 3, 4, 5, 6].map((n) => mcq({
    slug: 'product-' + n, arena: true, d: 1,
    stem: 'For total cell count, use cells per square × number of squares. The factors are ' + n + ' and 7. What is the product?',
    options: [n + 7, n * 7, n * 7 + 1, n * 7 - 1].map(String), answer: 1,
    why: {}, hints: ['Multiply the factors.'], solution: n + ' × 7 = ' + n * 7 + ' cells.',
  })),
]);
