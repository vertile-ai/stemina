import assert from "node:assert/strict";
import test from "node:test";
import { assessmentSettings, autoMark, hasAnswer, publicQuestion, readAnswer, readQuestions, readReview } from "./assessment.mjs";

const [power, energy] = readQuestions([
  { kind: "working", prompt: "Evaluate $16^{-3/4}$.", marks: 4, criteria: [
    { prompt: "Use a root or equivalent base", marks: 2 },
    { prompt: "Take a reciprocal", marks: 1 },
    { prompt: "Correct value", marks: 1 },
  ] },
  { kind: "working", prompt: "Find the change in kinetic energy for 2 kg going from 3 to 5 m/s.", marks: 4 },
]);
const examples = [
  ["root first", ["16^{1/4}=2", "2^{-3}=1/8"], [2, 1, 1], 4],
  ["reciprocal first", ["1/16^{3/4}", "1/(2^3)=1/8"], [2, 1, 1], 4],
  ["equivalent base in one line", ["(2^4)^{-3/4}=2^{-3}=1/8"], [2, 1, 1], 4],
  ["arithmetic slip with valid method", ["1/(16^{1/4})^3", "1/2^3=1/6"], [2, 1, 0], 3],
  ["missed negative sign", ["(16^{1/4})^3=2^3=8"], [2, 0, 0], 2],
  ["right result only", ["1/8"], [0, 0, 1], 1],
  ["unrelated working", ["16-3=13"], [0, 0, 0], 0],
];
for (const [name, formulae, marks, expected] of examples) {
  test(name, () => {
    const a = { text: "", files: [] };
    readAnswer(power, a, { lines: formulae.map(formula => ({ formula })) });
    assert.deepEqual(a.lines.map(l => l.formula), formulae);
    assert.equal(hasAnswer(a), true);
    assert.equal(autoMark(power, a), null);
    const review = { criteria: marks.map((mark, j) => ({ mark, feedback: mark < power.criteria[j].marks ? "Criterion not fully demonstrated." : "" })) };
    assert.equal(readReview({ questions: [power], answers: [a] }, [review], false)[0].mark, expected);
  });
}
test("equivalent term order and flexible holistic marks", () => {
  for (const [formula, mark] of [["25+(-9)=16",4], ["-9+25=16",4], ["2(5-3)^2=16",1]]) {
    const a = { text: "", files: [] };
    readAnswer(energy, a, { lines: [{ formula, note: "Energy change in joules." }] });
    assert.equal(autoMark(energy, a), null);
    const entry = { mark, feedback: mark === 1 ? "Result only. Recheck the model and arithmetic." : "", lineFeedback: ["Reviewed in context."] };
    assert.deepEqual(readReview({ questions: [energy], answers: [a] }, [entry], false)[0], entry);
  }
});
test("empty work, unfinished and invalid marking", () => {
  const a = { text: "", files: [] };
  readAnswer(power, a, { lines: [{formula: " "}] });
  assert.equal(hasAnswer(a), false);
  assert.equal(publicQuestion(power).criteria, undefined);
  const c = { questions: [power], answers: [a] };
  const grade = (...marks) => [{ criteria: marks.map(mark => ({ mark, feedback: "Reviewed." })) }];
  assert.equal(readReview(c, grade(1.5, null, 1), true)[0].mark, null);
  assert.equal(readReview(c, grade(1.5, 1, 1), false)[0].mark, 3.5);
  for (const invalid of [grade(2,null,1),grade(3,1,1),grade(-1,1,1),grade(2,1)]) {
    assert.throws(() => readReview(c, invalid, false));
  }
});

test("null entries in a question's criteria or parts are a 400, never a crash", () => {
  for (const q of [{ kind: "working", prompt: "Show it.", marks: 2, criteria: [null] }, { kind: "short", prompt: "Parts", parts: [null] }, null]) {
    assert.throws(() => readQuestions([q]), (e) => e.status === 400, JSON.stringify(q));
  }
});

// Monitoring, 6 Dec 2026: POST /api/classes/:id/assignment (homework.assign) answered 500 when a criterion was null.
// Every reader here is fed request bodies or records that may be partial; a null or wrongly typed field is a 400 or is
// read as missing, never a TypeError.
test("partial or wrongly typed fields never crash the assessment readers", () => {
  const is400 = (f, what) => assert.throws(f, (e) => e.status === 400, what);
  is400(() => readQuestions([{ kind: "choice", prompt: "p", marks: 1, options: ["a", "b"], correct: [], subject: "gamsat", bankId: 5 }]), "a numeric bankId");
  is400(() => readReview({ questions: [{ kind: "working", marks: 2 }], answers: [] }, [{ mark: 1 }], false), "a working question with no stored answer");
  assert.equal(readReview({ questions: [{ kind: "working", marks: 2 }], answers: [] }, [{ mark: 2 }], false)[0].mark, 2);
  is400(() => readReview({ questions: [{ kind: "working", marks: 2, criteria: [null] }], answers: [{}] }, [{ criteria: [{ mark: 1 }] }], true), "a null criterion");
  is400(() => readReview({ questions: [{ kind: "short", parts: [null] }], answers: [{}] }, [{ parts: [{ mark: 1 }] }], true), "a null part");
  is400(() => readReview({}, [], true), "a record with no questions");
  is400(() => readAnswer({ kind: "multi" }, {}, { selected: [0] }), "a multi question with no options");
  is400(() => readAnswer({ kind: "choice" }, {}, { text: "a" }), "a choice question with no options");
  is400(() => readAnswer(undefined, {}, { text: "a" }), "no question");
  is400(() => readAnswer({ kind: "short" }, {}, null), "no body");
  assert.equal(autoMark({ kind: "choice", correct: "0", options: ["a"] }, { text: "a" }), null);
  assert.deepEqual(publicQuestion({ kind: "short", prompt: "p", parts: [null, { label: "a", answer: "x" }] }).parts, [{}, { label: "a" }]);
  assert.deepEqual(assessmentSettings(null), { assessmentType: "homework", reviewMode: "final" });
});
