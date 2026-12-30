// node --test apps/classes-server/question-bank.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkFiles, parseQuestionFile } from "./question-bank.mjs";

const front = "---\nsubject: math\nyear: 11\ntopic: Differentiation\ntitle: Power rule\n---\n";
const valid = `${front}
## Q1 {id=d-single type=single marks=1}
What is the derivative of $x^2$?

- [ ] $x$
- [x] $2x$
- [ ] $x^2$

::: solution
Bring the power down: $\\frac{d}{dx}x^2 = 2x$.
:::

## Q2 {id=d-multi type=multi marks=2}
Tick every function whose derivative is $0$.

- [x] $5$
- [ ] $x$
- [x] $\\pi$

## Q3 {id=d-parts type=short}
Differentiate each function.

::: solution
Use the power rule.
:::

### (a) {marks=1}
$x^3$

::: answer
$3x^2$
:::

### (b) {marks=2}
$4x^5$

::: solution
$20x^4$
:::

## Q4 {id=d-extended type=extended marks=3}
Explain why the derivative of a constant is zero.

$$\\lim_{h \\to 0} \\frac{c - c}{h} = 0$$

::: answer
A constant does not change.
:::
`;

test("a valid file with all four types and parts", () => {
  const { meta, questions, errors } = parseQuestionFile(valid);
  assert.deepEqual(errors, []);
  assert.deepEqual(meta, { subject: "math", year: "11", topic: "Differentiation", title: "Power rule" });
  assert.deepEqual(questions.map((q) => [q.id, q.kind, q.marks]), [
    ["d-single", "choice", 1], ["d-multi", "multi", 2], ["d-parts", "short", 3], ["d-extended", "extended", 3],
  ]);
  const [single, multi, parts, extended] = questions;
  assert.equal(single.prompt, "What is the derivative of $x^2$?");
  assert.deepEqual(single.options, ["$x$", "$2x$", "$x^2$"]);
  assert.deepEqual(single.correct, [1]);
  assert.equal(single.solution, "Bring the power down: $\\frac{d}{dx}x^2 = 2x$.");
  assert.deepEqual(multi.correct, [0, 2]);
  assert.equal(parts.solution, "Use the power rule.");
  assert.deepEqual(parts.parts, [
    { label: "a", prompt: "$x^3$", marks: 1, answer: "$3x^2$" },
    { label: "b", prompt: "$4x^5$", marks: 2, solution: "$20x^4$" },
  ]);
  assert.equal(extended.prompt, "Explain why the derivative of a constant is zero.\n\n$$\\lim_{h \\to 0} \\frac{c - c}{h} = 0$$");
  assert.equal(extended.answer, "A constant does not change.");
});

test("marks that equal the sum of the parts are accepted", () => {
  const { errors } = parseQuestionFile(`${front}\n## Q1 {id=a type=short marks=3}\nP\n\n### (a) {marks=1}\nx\n\n### (b) {marks=2}\ny\n`);
  assert.deepEqual(errors, []);
});

const q = (heading, body = "Prompt.\n") => `${front}\n${heading}\n${body}`;
const cases = [
  ["missing front matter", "## Q1 {id=a type=short marks=1}\nP\n", 1, "Start the file with front matter"],
  ["missing subject", "---\nyear: 11\ntopic: T\n---\n## Q1 {id=a type=short marks=1}\nP\n", 4, "Missing front matter `subject`"],
  ["unknown subject", "---\nsubject: art\nyear: 11\ntopic: T\n---\n## Q1 {id=a type=short marks=1}\nP\n", 2, "Unknown subject `art`"],
  ["year not an integer", "---\nsubject: math\nyear: eleven\ntopic: T\n---\n## Q1 {id=a type=short marks=1}\nP\n", 3, "Year must be a whole number"],
  ["unknown front matter key", "---\nsubject: math\nyear: 11\ntopic: T\nauthor: me\n---\n## Q1 {id=a type=short marks=1}\nP\n", 5, "Unknown front matter key `author`"],
  ["missing id", q("## Q1 {type=short marks=1}"), 8, "Missing attribute `id`"],
  ["missing type", q("## Q1 {id=a marks=1}"), 8, "Missing attribute `type`"],
  ["unknown attribute", q("## Q1 {id=a type=short marks=1 level=2}"), 8, "Unknown attribute `level`"],
  ["unknown type", q("## Q1 {id=a type=essay marks=1}"), 8, "Unknown type `essay`"],
  ["bad id", q("## Q1 {id=Bad_Id type=short marks=1}"), 8, "lowercase letters, digits and hyphens"],
  ["single with two ticks", q("## Q1 {id=a type=single marks=1}", "P\n\n- [x] one\n- [x] two\n"), 8, "exactly one ticked option; found 2"],
  ["single with no tick", q("## Q1 {id=a type=single marks=1}", "P\n\n- [ ] one\n- [ ] two\n"), 8, "exactly one ticked option; found 0"],
  ["multi with no tick", q("## Q1 {id=a type=multi marks=1}", "P\n\n- [ ] one\n- [ ] two\n"), 8, "at least one ticked option; found 0"],
  ["duplicate single-answer text", q("## Q1 {id=a type=single marks=1}", "P\n\n- [ ] one\n- [x] one\n"), 8, "different text"],
  ["one option", q("## Q1 {id=a type=single marks=1}", "P\n\n- [x] one\n"), 8, "at least two options; found 1"],
  ["marks missing", q("## Q1 {id=a type=short}"), 8, "Missing attribute `marks`"],
  ["marks not matching the parts", q("## Q1 {id=a type=short marks=5}", "P\n\n### (a) {marks=1}\nx\n\n### (b) {marks=2}\ny\n"), 8, "Marks 5 do not match the parts, which add up to 3"],
  ["part without marks", q("## Q1 {id=a type=short}", "P\n\n### (a) {}\nx\n"), 11, "Missing attribute `marks`"],
  ["unclosed block", q("## Q1 {id=a type=short marks=1}", "P\n\n::: solution\nNever closed.\n\n## Q2 {id=b type=short marks=1}\nQ\n"), 11, "Unclosed `::: solution` block"],
  ["unclosed block at the end", q("## Q1 {id=a type=short marks=1}", "P\n\n::: answer\nNever closed.\n"), 11, "Unclosed `::: answer` block"],
  ["part labels out of order", q("## Q1 {id=a type=short}", "P\n\n### (a) {marks=1}\nx\n\n### (c) {marks=1}\ny\n"), 14, "Part (c) is out of order; expected (b)"],
  ["empty prompt", q("## Q1 {id=a type=short marks=1}", "\n::: answer\nx\n:::\n"), 8, "has an empty prompt"],
  ["empty part prompt", q("## Q1 {id=a type=short}", "P\n\n### (a) {marks=1}\n\n::: answer\nx\n:::\n"), 11, "Part (a) has an empty prompt"],
  ["image", q("## Q1 {id=a type=short marks=1}", "Look at ![graph](graph.png).\n"), 9, "Images are not supported outside /bank-figures/"],
  ["raw HTML", q("## Q1 {id=a type=short marks=1}", "Read <b>this</b>.\n"), 9, "Raw HTML is not supported in bank questions yet"],
  ["answer block on a choice question", q("## Q1 {id=a type=single marks=1}", "P\n\n- [x] one\n- [ ] two\n\n::: answer\none\n:::\n"), 14, "take no `::: answer` block"],
  ["parts on a choice question", q("## Q1 {id=a type=single marks=1}", "P\n\n### (a) {marks=1}\nx\n"), 11, "Only short and extended questions have parts"],
  ["options on a short question", q("## Q1 {id=a type=short marks=1}", "P\n\n- [x] one\n"), 11, "Only single and multiple answer questions have options"],
];
for (const [name, source, line, message] of cases)
  test(`refused: ${name}`, () => {
    const { errors } = parseQuestionFile(source);
    assert(errors.some((e) => e.line === line && e.message.includes(message)), JSON.stringify(errors));
  });

test("maths with < and > is not mistaken for HTML", () => {
  assert.deepEqual(parseQuestionFile(q("## Q1 {id=a type=short marks=1}", "Solve $a<b$ and $c>d$.\n")).errors, []);
});

test("a duplicate id is refused naming both places", () => {
  const dir = mkdtempSync(join(tmpdir(), "bank-test-"));
  try {
    writeFileSync(join(dir, "one.md"), q("## Q1 {id=same type=short marks=1}"));
    writeFileSync(join(dir, "two.md"), q("## Q1 {id=other type=short marks=1}", "P\n\n## Q2 {id=same type=short marks=1}\nQ\n"));
    const result = checkFiles([join(dir, "one.md"), join(dir, "two.md")], dir);
    assert.deepEqual(result.errors, ["two.md:11: Duplicate id `same`, first used at one.md:8."]);
    assert.deepEqual(result.questions, [], "nothing is loaded from an invalid bank");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a chemistry fill-in keeps its answer private and grades element symbols case-sensitively", async () => {
  const { readQuestions, publicQuestion, autoMark } = await import("./assessment.mjs");
  const parsed = parseQuestionFile(front + "\n## Q1 {id=gas type=blank marks=2}\nGas formula: □.\n::: answer\nH2\n:::\n");
  assert.deepEqual(parsed.errors, []);
  const [question] = readQuestions(parsed.questions);
  assert.equal(publicQuestion(question).answer, undefined);
  assert.equal(autoMark(question, { text: " H₂ " }), 2);
  assert.equal(autoMark(question, { text: "h2" }), 0);
  assert.equal(autoMark(question, { text: "" }), null);
});

test("teacher use stays outside student questions and paired vocabulary keys accept mixed case", async () => {
  const { readQuestions, publicQuestion, autoMark } = await import("./assessment.mjs");
  const parsed = parseQuestionFile(front + "\n## Q1 {id=electrode type=blank marks=1}\nTopic: Electrochemistry\nTeacher use: Warm-up\n\nThe oxidation electrode is the □.\n::: answer\nanode\nAnode\n:::\n");
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.questions[0].teacherUse, "Warm-up");
  const [item] = readQuestions(parsed.questions);
  assert.equal(publicQuestion(item).teacherUse, undefined);
  assert.equal(autoMark(item, { text: "ANoDE" }), 1);
  assert.equal(autoMark(item, { text: "cathode" }), 0);
});

// ---------- Null safety (hardening, Dec 2026) ----------
import { autoMark, hasAnswer } from "./assessment.mjs";

test("hasAnswer and autoMark treat a missing or partial answer as unanswered", () => {
  for (const a of [undefined, null, {}, { text: null }, { text: "", files: null }, { parts: [null, ""] }]) assert.equal(hasAnswer(a), false, JSON.stringify(a));
  assert.equal(hasAnswer({ text: "x" }), true);
  assert.equal(autoMark({ kind: "choice", options: ["a"], correct: [0], marks: 1 }, undefined), null);
  assert.equal(autoMark(undefined, { text: "a" }), null);
  assert.equal(autoMark({ kind: "blank", marks: 1 }, { text: "x" }), null, "a blank question with no stored answer needs the tutor");
  assert.equal(autoMark({ kind: "multi", options: ["a", "b"], correct: [1], marks: 2 }, { selected: "1" }), null);
  assert.equal(autoMark({ kind: "choice", correct: [0], marks: 1 }, { text: "a" }), 0, "missing options never throw");
});

test("a numeric blank accepts an equivalent typed or typeset fraction", () => {
  const q = { kind: "blank", marks: 1, answer: "0.5" };
  for (const text of ["1/2", "$\\frac12$", "$\\frac{2}{4}$"]) assert.equal(autoMark(q, { text }), 1);
  for (const text of ["1/0", "0.5001", "1/2 kg"]) assert.equal(autoMark(q, { text }), 0);
});
