// The question bank: Markdown files with declared structure, one per topic, under
// <SACE_ROOT>/Resources/<subject>/question-bank/*.md. `parseQuestionFile` turns one file's text into questions or
// errors; a file is either valid or it is not. `readBank` checks every bank file and `writeBank` replaces the rows.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { SUBJECTS, isSubject } from "./subjects.mjs";

const TYPES = { blank: "blank", single: "choice", multi: "multi", short: "short", extended: "extended" };
const FRONT_KEYS = ["subject", "year", "topic", "title", "source"];
const LABELS = "abcdefghijkl";
const isId = (id) => /^[a-z0-9][a-z0-9-]*$/.test(id);
const isMarks = (value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 100;
// Prompt and block text without blank lines at either end; everything else, maths included, is kept exactly.
const text = (lines) => {
  const all = lines.map((l) => l.line);
  while (all.length && !all[0].trim()) all.shift();
  while (all.length && !all.at(-1).trim()) all.pop();
  return all.join("\n");
};

/**
 * @param {string} source the file's Markdown
 * @returns {{ meta: Record<string, string>, questions: object[], errors: { line: number, message: string }[] }}
 */
export function parseQuestionFile(source) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const errors = [];
  const fail = (line, message) => errors.push({ line, message });
  const meta = {};
  const questions = [];
  if (lines[0]?.trim() !== "---") {
    fail(1, "Start the file with front matter between `---` lines.");
    return { meta, questions, errors };
  }
  const metaLine = {};
  let i = 1;
  for (; i < lines.length && lines[i].trim() !== "---"; i++) {
    if (!lines[i].trim()) continue;
    const m = /^([A-Za-z]+):\s*(.*?)\s*$/.exec(lines[i]);
    if (!m) {
      fail(i + 1, "Write front matter as `key: value`.");
      continue;
    }
    const [, key, raw] = m;
    if (!FRONT_KEYS.includes(key)) fail(i + 1, `Unknown front matter key \`${key}\`; use ${FRONT_KEYS.join(", ")}.`);
    else if (key in meta) fail(i + 1, `Duplicate front matter key \`${key}\`.`);
    else {
      meta[key] = /^(["']).*\1$/.test(raw) ? raw.slice(1, -1) : raw;
      metaLine[key] = i + 1;
    }
  }
  if (i >= lines.length) {
    fail(1, "Front matter is not closed; end it with a `---` line.");
    return { meta, questions, errors };
  }
  for (const key of ["subject", "year", "topic"]) if (!meta[key]) fail(metaLine[key] ?? i + 1, `Missing front matter \`${key}\`.`);
  if (meta.subject && !isSubject(meta.subject))
    fail(metaLine.subject, `Unknown subject \`${meta.subject}\`; use ${SUBJECTS.map((s) => s.key).join(", ")}.`);
  if (meta.year && !(/^\d+$/.test(meta.year) && Number(meta.year) >= 1 && Number(meta.year) <= 12))
    fail(metaLine.year, "Year must be a whole number from 1 to 12.");

  // Images and raw HTML are refused on any content line. Maths is left out of the HTML check, so $a<b$ is fine.
  const content = (line, ln) => {
    const plain = line.replace(/\$\$.*?\$\$|\$[^$]*\$/g, "");
    if (/!\[[^\]]*\]/.test(plain.replace(/!\[[^\]]*\]\(\/bank-figures\/[a-z0-9-]+\.(?:svg|png|jpg)\)/g, ""))) fail(ln, "Images are not supported outside /bank-figures/.");
    if (/<\/?[A-Za-z][A-Za-z0-9-]*(\s[^<>]*)?\/?>|<!--/.test(plain))
      fail(ln, "Raw HTML is not supported in bank questions yet; write it in Markdown.");
    return { line, ln };
  };
  const attributes = (source, allowed, ln) => {
    const out = {};
    for (const token of source.trim().split(/\s+/).filter(Boolean)) {
      const m = /^([a-z]+)=(\S+)$/.exec(token);
      if (!m) fail(ln, `Write the attribute \`${token}\` as name=value.`);
      else if (!allowed.includes(m[1])) fail(ln, `Unknown attribute \`${m[1]}\`; use ${allowed.join(", ")}.`);
      else if (m[1] in out) fail(ln, `Duplicate attribute \`${m[1]}\`.`);
      else out[m[1]] = m[2];
    }
    return out;
  };

  let q = null; // the question being read
  let scope = null; // the question or part that receives prompt lines and blocks
  let block = null; // an open ::: block
  let headings = 0;
  const finish = () => {
    if (!q || q.broken) return;
    const prompt = text(q.promptLines);
    if (!prompt) fail(q.ln, `Question ${q.id} has an empty prompt.`);
    const choices = q.type === "single" || q.type === "multi";
    const out = { id: q.id, line: q.ln, kind: TYPES[q.type], prompt, marks: Number(q.marks), options: [] };
    if (q.topic) out.topic = q.topic;
    if (q.teacherUse) out.teacherUse = q.teacherUse;
    if (choices) {
      if (q.parts.length) return; // reported where the part started
      if (q.marks === undefined) fail(q.ln, "Missing attribute `marks`.");
      if (q.options.length < 2) fail(q.ln, `A ${q.type === "single" ? "single" : "multiple"} answer question needs at least two options; found ${q.options.length}.`);
      if (q.options.length > 12) fail(q.ln, "Use at most 12 options.");
      const ticked = q.options.filter((o) => o.ticked).length;
      if (q.type === "single" && ticked !== 1)
        fail(q.ln, `A single answer question needs exactly one ticked option; found ${ticked}.`);
      if (q.type === "multi" && ticked < 1) fail(q.ln, "A multiple answer question needs at least one ticked option; found 0.");
      out.options = q.options.map((o) => o.text);
      if (q.type === "single" && new Set(out.options).size !== out.options.length)
        fail(q.ln, "Use different text for each single-answer option.");
      out.correct = q.options.flatMap((o, index) => (o.ticked ? [index] : []));
    } else if (q.parts.length) {
      if (q.parts.length > 12) fail(q.ln, "Use at most 12 parts.");
      const sum = q.parts.reduce((total, p) => total + (p.marks || 0), 0);
      if (q.marks !== undefined && Number(q.marks) !== sum)
        fail(q.ln, `Marks ${q.marks} do not match the parts, which add up to ${sum}.`);
      out.marks = sum;
      out.parts = q.parts.map((p) => {
        const partPrompt = text(p.promptLines);
        if (!partPrompt) fail(p.ln, `Part (${p.label}) has an empty prompt.`);
        return { label: p.label, prompt: partPrompt, marks: p.marks, ...p.blocks };
      });
    } else if (q.marks === undefined) fail(q.ln, "Missing attribute `marks`; a question without parts needs marks.");
    if (q.type === "blank" && (q.parts.length || !q.blocks.answer || prompt.split("□").length !== 2))
      fail(q.ln, "A fill-in needs a □ in the prompt and an answer block, with one accepted spelling per line.");
    Object.assign(out, q.blocks);
    questions.push(out);
  };
  const closeBlock = () => {
    const body = text(block.lines);
    if (!body) fail(block.start, `The \`::: ${block.kind}\` block is empty.`);
    else if (block.target.blocks[block.kind] !== undefined) fail(block.start, `Duplicate \`::: ${block.kind}\` block.`);
    else block.target.blocks[block.kind] = body;
    block = null;
  };

  for (let n = i + 1; n < lines.length; n++) {
    const line = lines[n];
    const ln = n + 1;
    if (block) {
      if (/^:::\s*$/.test(line)) {
        closeBlock();
        continue;
      }
      if (!/^#{2,3} /.test(line)) {
        if (!q.broken) block.lines.push(content(line, ln));
        continue;
      }
      fail(block.start, `Unclosed \`::: ${block.kind}\` block; close it with a \`:::\` line.`);
      block = null;
    }
    if (/^## /.test(line)) {
      finish();
      headings++;
      const m = /^## Q(\d+) \{([^}]*)\}\s*$/.exec(line);
      q = { ln, promptLines: [], options: [], parts: [], blocks: {}, phase: "prompt" };
      scope = q;
      if (!m) {
        fail(ln, "Write a question heading as `## Q<number> {id=<slug> type=<single|multi|blank|short|extended> marks=<n>}`.");
        q.broken = true;
        continue;
      }
      if (Number(m[1]) !== headings) fail(ln, `Question Q${m[1]} is out of order; expected Q${headings}.`);
      const a = attributes(m[2], ["id", "type", "marks"], ln);
      if (a.id === undefined) fail(ln, "Missing attribute `id`.");
      else if (!isId(a.id)) fail(ln, `The id \`${a.id}\` must use only lowercase letters, digits and hyphens.`);
      if (a.type === undefined) fail(ln, "Missing attribute `type`.");
      else if (!Object.hasOwn(TYPES, a.type)) fail(ln, `Unknown type \`${a.type}\`; use single, multi, blank, short or extended.`);
      if (a.marks !== undefined && !isMarks(a.marks)) fail(ln, "Marks must be a whole number from 1 to 100.");
      Object.assign(q, { id: a.id, type: a.type, marks: a.marks });
      q.broken = !a.id || !isId(a.id) || !Object.hasOwn(TYPES, a.type || "") || (a.marks !== undefined && !isMarks(a.marks));
      continue;
    }
    if (!q) {
      if (line.trim()) fail(ln, "Text before the first question; start each question with `## Q<number> {…}`.");
      continue;
    }
    if (q.broken) continue;
    if (ln === q.ln + 1 && line.startsWith("Topic: ")) {
      q.topic = line.slice(7).trim();
      if (!q.topic || q.topic.length > 160) fail(ln, "Use a topic of 1–160 characters.");
      continue;
    }
    if (ln === q.ln + 2 && q.topic && line.startsWith("Teacher use: ")) {
      q.teacherUse = line.slice(13).trim();
      if (!q.teacherUse || q.teacherUse.length > 300) fail(ln, "Use a teacher note of 1–300 characters.");
      continue;
    }
    if (/^### /.test(line)) {
      const m = /^### \(([a-z])\) \{([^}]*)\}\s*$/.exec(line);
      if (q.type === "single" || q.type === "multi") fail(ln, "Only short and extended questions have parts.");
      const part = { ln, label: m?.[1], promptLines: [], blocks: {}, phase: "prompt" };
      scope = part;
      if (!m) {
        fail(ln, "Write a part heading as `### (a) {marks=<n>}`.");
        continue;
      }
      const expected = LABELS[q.parts.length] || "?";
      if (m[1] !== expected) fail(ln, `Part (${m[1]}) is out of order; expected (${expected}).`);
      const a = attributes(m[2], ["marks"], ln);
      if (a.marks === undefined) fail(ln, "Missing attribute `marks`.");
      else if (!isMarks(a.marks)) fail(ln, "Marks must be a whole number from 1 to 100.");
      else part.marks = Number(a.marks);
      q.parts.push(part);
      continue;
    }
    if (/^:::/.test(line)) {
      const m = /^:::\s*(answer|solution)\s*$/.exec(line);
      if (!m) fail(ln, /^:::\s*$/.test(line) ? "A `:::` line with no open block." : "Unknown block; use `::: answer` or `::: solution`.");
      else {
        if (m[1] === "answer" && (q.type === "single" || q.type === "multi"))
          fail(ln, "Single and multiple answer questions take no `::: answer` block; the ticked options are the answer.");
        block = { kind: m[1], start: ln, lines: [], target: scope };
        scope.phase = "after";
      }
      continue;
    }
    if (/^\s*[-*+]\s+\[/.test(line)) {
      const m = /^- \[( |x)\] (.*\S.*)$/.exec(line);
      if (!m) fail(ln, "Write each option as `- [ ] text` or `- [x] text`.");
      else if (q.type !== "single" && q.type !== "multi") fail(ln, "Only single and multiple answer questions have options.");
      else if (scope.phase === "after") fail(ln, "Put the options before the `:::` blocks.");
      else {
        content(line, ln);
        if (m[2].trim().length > 500) fail(ln, "Keep each option under 500 characters.");
        q.options.push({ text: m[2].trim(), ticked: m[1] === "x" });
        scope.phase = "options";
      }
      continue;
    }
    if (scope.phase === "prompt") scope.promptLines.push(content(line, ln));
    else if (line.trim())
      fail(ln, scope.phase === "options"
        ? "Text after the options; write each option on one line."
        : "Text after a `:::` block; write the prompt first, then options or parts, then the answer and solution.");
  }
  if (block) fail(block.start, `Unclosed \`::: ${block.kind}\` block; close it with a \`:::\` line.`);
  finish();
  if (!headings) fail(i + 1, "No questions; start each question with `## Q<number> {…}`.");
  return { meta, questions, errors };
}

// Bank files under a SACE checkout, sorted.
export function bankFiles(saceRoot) {
  const resources = join(saceRoot, "Resources");
  if (!existsSync(resources)) return [];
  return readdirSync(resources)
    .map((subject) => join(resources, subject, "question-bank"))
    .filter((dir) => existsSync(dir) && statSync(dir).isDirectory())
    .flatMap((dir) => readdirSync(dir).filter((name) => name.endsWith(".md")).map((name) => join(dir, name)))
    .sort();
}

// Checks files together (ids are unique across all of them). Paths in rows and errors are relative to `base`.
export function checkFiles(paths, base) {
  const errors = [];
  const questions = [];
  const seen = new Map();
  for (const path of paths) {
    const file = relative(base, path);
    const parsed = parseQuestionFile(readFileSync(path, "utf8"));
    for (const e of parsed.errors) errors.push(`${file}:${e.line}: ${e.message}`);
    parsed.questions.forEach((q, order) => {
      const at = `${file}:${q.line}`;
      if (seen.has(q.id)) return errors.push(`${at}: Duplicate id \`${q.id}\`, first used at ${seen.get(q.id)}.`);
      seen.set(q.id, at);
      const { line, ...question } = q;
      const { meta } = parsed;
      questions.push({
        ...question, subject: meta.subject, year: Number(meta.year), topic: q.topic || meta.topic, ...(meta.source ? { source: meta.source } : {}), title: meta.title || meta.topic, file, order,
      });
    });
  }
  return { files: paths.length, questions: errors.length ? [] : questions, errors };
}

export const readBank = (saceRoot) => checkFiles(bankFiles(saceRoot), saceRoot);

// Replaces shared file-based questions inside the caller's transaction. Homework already set keeps its own copies.
export async function writeBank(tx, questions) {
  await tx`delete from classes_questions where question->>'owner' is null and id not like 'gamsat:%'`;
  for (const q of questions) await tx`insert into classes_questions values (${q.id}, ${tx.json(q)})`;
}
