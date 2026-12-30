import { defineQuestions } from '../../../src/define';
import { mcq } from '../../../src/q';

export default defineQuestions('DEMO2', [
  mcq({
    slug: 'units', d: 1, stem: 'Which unit could describe distance?',
    options: ['m', 'm/s', 's', 'kg'], answer: 0,
    hints: ['Consider the unit of the product.'], why: {},
    solution: 'The result of speed × time can be given in m.',
  }),
  ...[2, 3, 4, 5, 6].map((n) => mcq({
    slug: 'product-' + n, arena: true, d: 1,
    stem: 'For distance, use speed × time. The factors are ' + n + ' and 5. What is the product?',
    options: [n + 5, n * 5, n * 5 + 1, n * 5 - 1].map(String), answer: 1,
    why: {}, hints: ['Multiply the factors.'], solution: n + ' × 5 = ' + n * 5 + ' m.',
  })),
]);
