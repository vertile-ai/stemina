import { isSubject } from "./subjects.mjs";
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
function check(ok, msg) {
  if (!ok) fail(400, msg);
}
function field(x, max = 12000) {
  check(
    typeof x === "string" && x.trim() && x.length <= max,
    "Check the required fields.",
  );
  return x.trim();
}
function assessmentSettings(input) {
  const { assessmentType = "homework", reviewMode = "final" } = input ?? {};
  check(["homework", "test", "exam"].includes(assessmentType), "Choose an assessment type.");
  check(["immediate", "final"].includes(reviewMode), "Choose when answers are reviewed.");
  return { assessmentType, reviewMode };
}
function publicQuestion({ correct, answer, solution, criteria, parts, ...q }) {
  return Array.isArray(parts) ? { ...q, parts: parts.map((part) => { const { answer, solution, ...p } = part ?? {}; return p; }) } : q;
}
// An answer counts once anything is typed, chosen, ticked or attached.
// Tolerates an answer missing from an old record (no answer at all, no text or no files): that is simply unanswered.
function hasAnswer(a) {
  if (!a || typeof a !== "object") return false;
  return Boolean(a.lines?.length || (typeof a.text === "string" && a.text.trim()) || a.files?.length || a.selected?.length ||
    (Array.isArray(a.parts) && a.parts.some((p) => typeof p === "string" && p.trim())));
}
// Blank answers can contain a decimal, a plain fraction or a typeset fraction.
// Compare those exactly, keeping names, units and chemical symbols case-sensitive.
function ratio(value) {
  const s = value.replace(/^\$(.*)\$$/, "$1").trim();
  const fraction = /^([+-]?\d{1,40})\s*\/\s*(\d{1,40})$/.exec(s);
  const typeset = /^([+-]?)\\[dt]?frac\s*(?:\{(\d{1,40})\}|(\d))\s*(?:\{(\d{1,40})\}|(\d))$/.exec(s);
  if (fraction || typeset) {
    const n = fraction ? fraction[1] : typeset[1] + (typeset[2] || typeset[3]);
    const d = BigInt(fraction ? fraction[2] : typeset[4] || typeset[5]);
    return d ? [BigInt(n), d] : null;
  }
  const decimal = /^([+-]?)(\d{0,40})(?:\.(\d{1,40}))?$/.exec(s);
  if (!decimal || !(decimal[2] || decimal[3])) return null;
  return [BigInt(decimal[1] + decimal[2] + (decimal[3] || "")), 10n ** BigInt(decimal[3]?.length || 0)];
}
// Single and multiple answer questions with their correct options marked: full marks for exactly the right
// selection, else zero. Null when the question needs the tutor (other types, older questions, nothing chosen).
function autoMark(q, a) {
  if (!q || typeof q !== "object" || !a || typeof a !== "object") return null;
  if (q.kind === "blank") {
    if (typeof a.text !== "string" || !a.text.trim() || typeof q.answer !== "string") return null;
    const normalize = (value) => value.trim().replace(/^\$\\ce\{([^{}]*)\}\$$/, "$1").replace(/[₀-₉]/g, digit => String(digit.charCodeAt(0) - 0x2080)).replace(/−/g, "-");
    const keys = q.answer.split("\n").map(normalize);
    const input = normalize(a.text);
    // Authors opt a word into case-insensitive marking by listing lower and title case.
    const match = keys.includes(input) || keys.some(key => /^[a-z]+$/.test(key) &&
      keys.includes(key[0].toUpperCase() + key.slice(1)) && input.toLowerCase() === key);
    if (match) return q.marks;
    const number = ratio(input);
    if (number && keys.some(key => {
      const expected = ratio(key);
      return expected && number[0] * expected[1] === number[1] * expected[0];
    })) return q.marks;
    return 0;
  }
  if (!["choice", "multi"].includes(q.kind) || !Array.isArray(q.correct) || !q.correct.length) return null;
  const chosen = q.kind === "multi" ? (Array.isArray(a.selected) ? a.selected : []) : a.text ? [(q.options || []).indexOf(a.text)] : [];
  if (!chosen.length) return null;
  const right = chosen.length === q.correct.length && q.correct.every((i) => chosen.includes(i));
  return right ? q.marks : 0;
}
function readQuestions(questions) {
  check(
    Array.isArray(questions) && questions.length <= 60,
    "Use up to 60 questions.",
  );
  return questions.map((q) => {
    check(q && KINDS.includes(q.kind), "Unknown question type.");
    const choices = q.kind === "choice" || q.kind === "multi";
    const options = choices && Array.isArray(q.options) ? q.options.map((o) => field(o, 500)) : [];
    check(!choices || (options.length >= 2 && options.length <= 12), "Add 2–12 choices.");
    // A question with parts takes its marks from them (below).
    if (q.kind === "blank") {
      check(q.parts === undefined && field(q.prompt).split("□").length === 2, "Use one □ per fill-in.");
      field(q.answer);
    }
    if (["math", "working"].includes(q.kind)) check(q.parts === undefined, "Use one answer per math fill-in.");
    const parted = !choices && q.parts !== undefined;
    const out = { kind: q.kind, prompt: field(q.prompt), marks: parted ? 0 : readMarks(q.marks), options };
    if (q.kind === "working" && q.criteria?.length) {
      check(Array.isArray(q.criteria) && q.criteria.length <= 12, "Use up to 12 scoring criteria.");
      out.criteria = q.criteria.map(c => ({ prompt: field(c?.prompt, 500), marks: readMarks(c?.marks) }));
      check(out.criteria.reduce((sum, c) => sum + c.marks, 0) === out.marks, "Criteria must add up to the question maximum.");
    }
    if (choices) {
      check(q.kind !== "choice" || new Set(options).size === options.length, "Use different text for each single-answer option.");
      const correct = q.correct;
      check(
        Array.isArray(correct) && new Set(correct).size === correct.length &&
          correct.every((i) => Number.isInteger(i) && i >= 0 && i < options.length) &&
          (q.kind === "multi" ? correct.length >= 1 : correct.length === 1 ||
            (correct.length === 0 && q.subject === "gamsat" && typeof q.bankId === "string" && q.bankId.startsWith("gamsat:"))),
        q.kind === "multi" ? "Tick every correct option." : "Tick the correct option.",
      );
      check(q.parts === undefined, "Only short and extended questions have parts.");
      out.correct = [...correct].sort((a, b) => a - b);
    } else {
      if (parted) {
        check(Array.isArray(q.parts) && q.parts.length >= 1 && q.parts.length <= 12, "Use 1–12 parts.");
        out.parts = q.parts.map((p) => ({
          label: field(p?.label, 8),
          prompt: field(p?.prompt),
          marks: readMarks(p?.marks),
          ...optionalText(p, "answer"),
          ...optionalText(p, "solution"),
        }));
        check(new Set(out.parts.map((p) => p.label)).size === out.parts.length, "Give each part its own label.");
        const sum = out.parts.reduce((total, p) => total + p.marks, 0);
        check(q.marks === undefined || q.marks === "" || Number(q.marks) === sum, "A question's marks are the sum of its parts.");
        out.marks = sum;
      }
      Object.assign(out, optionalText(q, "answer"));
    }
    Object.assign(out, optionalText(q, "solution"));
    // Copied from a question bank; stored and returned, nothing depends on them yet.
    if (q.bankId) out.bankId = field(q.bankId, 160);
    if (q.subject) {
      check(isSubject(q.subject), "Choose a subject.");
      out.subject = q.subject;
    }
    if (q.source) out.source = field(q.source);
    if (q.topic) out.topic = field(q.topic, 160);
    return out;
  });
}
const KINDS = ["choice", "multi", "short", "extended", "math", "blank", "working"];
function readMarks(value) {
  const marks = Number(value);
  check(Number.isInteger(marks) && marks >= 1 && marks <= 100, "Use 1–100 marks.");
  return marks;
}
// A model answer or solution: optional Markdown, left out when empty.
function optionalText(source, key) {
  const value = source?.[key];
  if (value === undefined || value === null) return {};
  check(typeof value === "string" && value.length <= 12000, "Check the answers and solutions.");
  return value.trim() ? { [key]: value.trim() } : {};
}
// A mark from the tutor: 0 up to the available marks, half marks allowed. Null only where `partial` allows it.
function readMark(value, max, partial = false) {
  if (partial && (value === null || value === undefined)) return null;
  check(typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max, "Check each mark.");
  return value;
}
function readFeedback(value) {
  check(value === undefined || value === null || (typeof value === "string" && value.length <= 4000), "Check the feedback.");
  return String(value ?? "").trim();
}
// The tutor's marks for every question, and for every part where a question has parts. On release a mark is needed
// everywhere, and feedback wherever the tutor marked by hand and marks were lost. An automatic mark left as it is
// stays labelled automatic.
function readReview(c, review, partial) {
  check(Array.isArray(c?.questions) && Array.isArray(review) && review.length === c.questions.length, partial ? "Check the marks." : "Mark every question.");
  const needFeedback = (mark, max, feedback) =>
    check(partial || mark >= max || feedback, "Write feedback where marks were lost.");
  return c.questions.map((q, i) => {
    const r = review[i];
    if (q.kind === "working") {
      const lines = Array.isArray(c.answers?.[i]?.lines) ? c.answers[i].lines : [];
      const notes = r?.lineFeedback ?? [];
      check(Array.isArray(notes) && notes.length <= lines.length, "Check the line feedback.");
      const lineFeedback = notes.map(readFeedback);
      const feedback = readFeedback(r?.feedback);
      if (q.criteria?.length) {
        check(Array.isArray(r?.criteria) && r.criteria.length === q.criteria.length, "Mark each criterion.");
        const criteria = q.criteria.map((criterion, j) => {
          const entry = r.criteria[j];
          const mark = readMark(entry?.mark, criterion?.marks, partial);
          const feedback = readFeedback(entry?.feedback);
          needFeedback(mark, criterion?.marks, feedback);
          return { mark, feedback };
        });
        const mark = criteria.some(c => c.mark === null) ? null : criteria.reduce((sum,c) => sum + c.mark, 0);
        return { mark, feedback, criteria, lineFeedback };
      }
      const mark = readMark(r?.mark, q.marks, partial);
      needFeedback(mark, q.marks, feedback);
      return { mark, feedback, lineFeedback };
    }
    if (q.parts?.length) {
      check(Array.isArray(r?.parts) && r.parts.length === q.parts.length, partial ? "Check the marks." : "Mark every part.");
      const parts = q.parts.map((p, j) => {
        const mark = readMark(r.parts[j]?.mark, p?.marks, partial);
        const feedback = readFeedback(r.parts[j]?.feedback);
        needFeedback(mark, p?.marks, feedback);
        return { mark, feedback };
      });
      const mark = parts.some((p) => p.mark === null) ? null : parts.reduce((t, p) => t + p.mark, 0);
      return { mark, feedback: "", parts };
    }
    const mark = readMark(r?.mark, q.marks, partial);
    const feedback = readFeedback(r?.feedback);
    const auto = mark !== null && mark === autoMark(q, c.answers?.[i]);
    if (!auto) needFeedback(mark, q.marks, feedback);
    return { mark, feedback, ...(auto ? { auto: true } : {}) };
  });
}
// Reads one answer for question `q`: typed text (a single answer is one of the options), ticked option numbers, or
// one text per part.
function readAnswer(q, a, b) {
  check(q && typeof q === "object" && a && typeof a === "object", "Unknown question.");
  check(b && typeof b === "object", "Check the answer.");
  const options = Array.isArray(q.options) ? q.options : [];
  if (q.kind === "working") {
    check(Array.isArray(b.lines) && b.lines.length <= 60 && b.lines.every(line => line && typeof line === "object" && !Array.isArray(line)),
      "Use up to 60 working lines.");
    a.lines = b.lines.map(line => ({
      formula: optionalText(line, "formula").formula || "",
      note: optionalText(line, "note").note || "",
    })).filter(line => line.formula || line.note);
  } else if (q.parts?.length) {
    check(
      Array.isArray(b.parts) && b.parts.length === q.parts.length &&
        b.parts.every((p) => typeof p === "string" && p.length <= 24000),
      "Answer each part.",
    );
    a.parts = b.parts;
  } else if (q.kind === "multi") {
    const picked = b.selected;
    check(
      Array.isArray(picked) && new Set(picked).size === picked.length &&
        picked.every((i) => Number.isInteger(i) && i >= 0 && i < options.length),
      "Tick options from this question.",
    );
    a.selected = [...picked].sort((x, y) => x - y);
  } else {
    check(typeof b.text === "string" && b.text.length <= 24000, "Answer too long.");
    if (q.kind === "choice" && b.text) check(options.includes(b.text), "Choose one option.");
    a.text = b.text;
  }
}

export { fail, check, field, assessmentSettings, publicQuestion, hasAnswer, autoMark, readQuestions, KINDS, readReview, readAnswer };
