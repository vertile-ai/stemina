// Topic numbering for display (pure; used by lib/arena.ts and tested without a database).

/**
 * Topic numbers as learners see them: the topic's position in its course (1, 2, 3 …), in course order (the order of
 * the mastery map; pass the topics in that order). Stored numbers come from the source course or pack (a mapped course
 * can have topics 2, 4, 9, or its source topic last), and stay as they are in ids and the database.
 */
export const topicDisplay = (ts: { number: number }[]) => {
  const pos = new Map(ts.map((t, i) => [t.number, i + 1]));
  const n = (k: number) => pos.get(k) ?? k;
  /** "Topic 2", "Topics 1–3" or "Topics 1, 3" for the scope's topics this course has. */
  const range = (numbers: number[]) => {
    const p = [...new Set(numbers.filter((k) => pos.has(k)).map(n))].sort((a, b) => a - b);
    if (p.length <= 1) return `Topic ${p[0] ?? ''}`.trim();
    return p.every((v, i) => i === 0 || v === p[i - 1] + 1) ? `Topics ${p[0]}–${p.at(-1)}` : `Topics ${p.join(', ')}`;
  };
  /** Authored scope text that is a topic reference ("Topics 3–4") is rewritten from the topics it covers here. */
  const text = (s: string, numbers: number[]) => (/^Topics? \d/.test(s) ? range(numbers) : s);
  return { n, text };
};
