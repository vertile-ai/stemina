// Homework screens: doing homework one question at a time, and the read-only handed-in or marked result.
import {
  api, attachmentChips, chosenOptions, clearFileUpload, emptyState, esc, fileList, fileUpload, hasAnswer, iconButton, kindIcons, kinds, longDate, localDay, meta, ms,
  plural, readOnlyChoices, richText, root, scored, setupInk, shortDate, stateChip, subjectOf, totalMarks,
} from "./ui.js";

// The question being answered. Kept so a save on navigation knows what the screen showed.
// `dirty` is true while the answer on screen has changes not yet saved. `saved` is the last save, per question.
function formulaPanel(id, label, value) {
  return `<div class="formula-answer">
          <label class="field" for="${id}">${label}</label>
          <math-field id="${id}" name="answer" aria-label="${label}">${esc(value)}</math-field>
          <button type="button" class="btn ghost sm" data-tools data-track="formula.tools">Formula tools</button>
          <details><summary data-track="homework.formula_open">Write a formula by hand</summary>
            <canvas width="720" height="200" aria-label="Handwrite this formula"></canvas>
            <div class="row-actions"><button type="button" class="btn" data-convert-formula data-track="homework.formula_convert" disabled>Convert</button>
            ${iconButton("ink_eraser", "Clear handwriting", { small: false, attrs: "data-clear-formula" })}</div>
          </details><p class="hint-text" role="status"></p></div>`;
}
function workingLine(line, index) {
  return `<div data-working-line>${formulaPanel(`working-${index}`, `Line ${index + 1}`, line.formula || "")}<label>Explanation (optional)<input data-line-note value="${esc(line.note || "")}"></label></div>`;
}
function reviewedLines(a, i, markForm, review) {
  return (a?.lines || []).map((line,j) => `<div class="part"><div><b>Line ${j+1}</b>${line.formula ? richText(`$${line.formula}$`, "answer-copy") : ""}${line.note ? `<p>${esc(line.note)}</p>` : ""}</div>${markForm ? `<label>Line feedback (optional)<textarea data-line-feedback="${i}">${esc(review?.lineFeedback?.[j] || "")}</textarea></label>` : review?.lineFeedback?.[j] ? labelled("Line feedback",review.lineFeedback[j],"") : ""}</div>`).join("");
}
export const doing = { id: null, step: 0, dirty: false, dirtyInk: false, saved: { key: "", at: "" } };
const qs = (sel) => root.querySelector(sel);
const savedKey = () => `${doing.id}/${doing.step}`;
export const unsaved = () => Boolean(doing.id && (doing.dirty || doing.dirtyInk) && qs(`[data-homework="${CSS.escape(doing.id)}"]`));

const answerFileTypes = ".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx,.txt,.csv";
const answerFileHint = "PDF, images, Word, Excel, PowerPoint, TXT or CSV · 20 MB per file";
const handInConfirm = `<div class="box confirm" id="hand-in-confirm" role="group" aria-labelledby="hand-in-q" hidden>
  <p id="hand-in-q">Hand in your homework? You won’t be able to change your answers.</p>
  <div class="row-actions">${iconButton("outbox", "Hand in now", { action: "hand-in", primary: true, small: false, text: "Hand in" })}${iconButton("close", "Keep working", { action: "hand-in-cancel", small: false, text: "Keep working" })}</div>
</div>`;

export function doingHomework(c, step) {
  if (!c.questions.length) {
    doing.id = null;
    const subject = subjectOf(c.subject);
    root.innerHTML = `<div class="crumb"><a href="#/homework">Homework</a>${ms("chevron_right")}<span>${esc(subject.label)}</span></div>
      <div class="sec-h title-row"><div><h1>${esc(c.title)}</h1>${c.due ? `<p class="sub">${meta("event", shortDate(c.due), `Due ${longDate(c.due)}`)}</p>` : ""}</div>${stateChip(c)}</div>
      <section class="sec"><h2>Homework files</h2>${fileList(c, c.materials)}</section>
      <section class="sec box form" aria-labelledby="answer-files-title"><h2 id="answer-files-title">Your answer</h2>${fileList(c, c.paper || [])}
        ${fileUpload({ id: "whole", name: "files", label: "Add answer files", hint: answerFileHint, accept: answerFileTypes, multiple: true })}
        <div class="row-actions">${iconButton("outbox", "Hand in homework", { action: "whole", primary: true, small: false, text: "Hand in" })}</div>
      </section>${handInConfirm}`;
    return;
  }
  doing.id = c.id;
  doing.step = step = Math.max(0, Math.min(step, c.questions.length - 1));
  doing.dirty = doing.dirtyInk = false;
  const savedAt = doing.saved.key === savedKey() ? doing.saved.at : "";
  const q = c.questions[step];
  const a = c.answers[step];
  const n = c.questions.length;
  const answered = (i) => hasAnswer(c.answers[i]);
  const steps = c.questions
    .map((_, i) => {
      const state = i === step ? "current" : answered(i) ? "answered" : "not answered";
      return `<button type="button" class="step${answered(i) ? " done" : ""}${i === step ? " cur" : ""}" data-action="step:${i}" aria-label="Question ${i + 1}, ${state}" title="Question ${i + 1}, ${state}"${i === step ? ' aria-current="step"' : ""}>${i + 1}</button>`;
    })
    .join("");
  const answer = q.parts?.length
    ? `<div class="parts">${q.parts
        .map(
          (p, j) => `<div class="part" data-part-label="${esc(p.label)}"><div class="q-meta"><b>(${esc(p.label)})</b>${meta("grade", p.marks, plural(p.marks, "mark"))}</div>${richText(p.prompt, "q-body part-prompt")}
            <label class="field">Your answer to (${esc(p.label)})<textarea name="part" data-part="${j}" class="ta">${esc(a.parts?.[j] || "")}</textarea></label></div>`,
        )
        .join("")}</div>`
    : q.kind === "choice"
      ? `<fieldset class="choices"><legend>Your answer</legend>${q.options
          .map(
            (x) =>
              `<label class="option"><input type="radio" name="choice" value="${esc(x)}" ${a.text === x ? "checked" : ""}>${richText(x, "option-copy")}</label>`,
          )
          .join("")}</fieldset>`
      : q.kind === "multi"
        ? `<fieldset class="choices"><legend>Your answer <small>Tick every correct option</small></legend>${q.options
            .map(
              (x, i) =>
                `<label class="option"><input type="checkbox" name="multi" value="${i}" ${a.selected?.includes(i) ? "checked" : ""}>${richText(x, "option-copy")}</label>`,
            )
            .join("")}</fieldset>`
        : q.kind === "working" ? `<div id="working-lines">${(a.lines?.length ? a.lines : [{}]).map(workingLine).join("")}</div>${iconButton("add", "Add line", { primary: true, small: false, attrs: 'id="add-line"' })}`
        : q.kind === "blank" ? `<label class="field">Fill in the blank<input name="answer" aria-label="Fill in the blank" autocomplete="off" value="${esc(a.text || "")}"></label>`
        : q.kind === "math" ? formulaPanel("formula-field", "Your formula", a.text || "")
        : `<label class="field">Your answer<textarea name="answer" class="ta">${esc(a.text)}</textarea></label>`;
  const back = `#/lesson/${c.id}`;
  root.innerHTML = `<div class="hw" data-subject="${esc(q.subject || c.subject)}" data-homework="${esc(c.id)}" data-locked="${!!a.locked}">
    <div class="hw-top">${iconButton("arrow_back", "Back to the lesson", { href: back })}
      <div class="hw-title"><b>${esc(c.title)}</b><div class="sub">${c.due && c.state !== "todo" ? meta("event", shortDate(c.due), `Due ${longDate(c.due)}`) : ""}${meta("grade", totalMarks(c), plural(totalMarks(c), "mark"))}${stateChip(c)}</div></div>
      <span class="saved" role="status" aria-live="polite">${savedAt ? ms("cloud_done") + esc(savedAt) : ""}</span>
      ${iconButton("download", "Download question PDF", { action: "worksheet" })}
      ${a.locked ? "" : iconButton("save", "Save this answer", { action: "save" })}
    </div>
    <div class="steps" aria-label="Questions">${steps}</div>
    <p class="steps-key">Answer in any order</p>
    <div class="q paper">
      <div class="q-meta"><b>Question ${step + 1}</b>${meta(kindIcons[q.kind], "", kinds[q.kind])}${meta("grade", q.marks, plural(q.marks, "mark"))}</div>
      ${q.source ? `<p class="sub">Source · ${esc(q.source)}</p>` : ""}
      ${richText(q.prompt, q.kind === "blank" && !a.locked ? "q-body prompt fill-in" : "q-body prompt")}
      ${a.locked ? `<p class="hint">Answer submitted. ${a.mark == null ? "Your tutor will mark this response." : esc(a.mark) + " / " + esc(q.marks)}</p>${reviewedLines(a,step,false,null)}${answerBlock(q, q, a.text, chosenOptions(q, a))}${(q.parts || []).map((part, i) => answerBlock(q, part, a.parts?.[i], [])).join("")}${voteButtons(c, step)}` : answer}
      ${attachmentChips(c, a.files)}
      <div ${a.locked ? "hidden" : ""}>
      <p class="field">Working</p>
      ${fileUpload({ id: "paper", label: "Attach files to this answer", hint: answerFileHint, accept: answerFileTypes, multiple: true })}
      <div class="attach">
        ${iconButton("polyline", "Draw a diagram", { href: `#/diagram/${c.id}/homework/${step}`, text: a.diagramCount ? `Draw · ${a.diagramCount} saved` : "Draw", small: false })}
        ${iconButton("draw", "Write by hand", { action: "draw", text: "Write by hand", small: false })}
      </div>
      <div class="ink" hidden>
        <canvas width="1400" height="700" aria-label="Handwriting area"></canvas>
        <div class="row-actions">${iconButton("ink_eraser", "Clear the new drawing", { action: "clear" })}</div>
      </div>
    </div>
      </div>
    ${c.reviewMode === "immediate" && !a.locked ? `<p id="answer-lock-hint" class="hint-text">You can’t change this answer after you submit it.</p>${iconButton("check", "Submit answer", { action: "check-answer", text: "Submit answer", attrs: 'aria-describedby="answer-lock-hint"' })}` : ""}
    <div class="whole" hidden>
      <div class="box"><h2>Upload your completed work</h2><p class="hint-text">Attach the documents or images that contain your answers.</p>
        ${fileUpload({ id: "whole", label: "Add completed work", hint: answerFileHint, accept: answerFileTypes, multiple: true })}
        <div class="row-actions">${iconButton("outbox", "Hand in homework", { action: "whole", primary: true, small: false, text: "Hand in" })}</div>
      </div>
    </div>
    <div class="hw-foot">
      ${step > 0 ? iconButton("arrow_back", `Back to question ${step}`, { action: "prev", small: false, text: String(step) }) : "<span></span>"}
      ${iconButton("file_upload", "Upload your completed work", { action: "toggle-whole", small: false })}
      ${step < n - 1
        ? `<button type="button" class="btn" data-action="next" aria-label="Next, question ${step + 2}" title="Next, question ${step + 2}">${step + 2}${ms("arrow_forward")}</button>`
        : iconButton("outbox", "Hand in homework", { action: "submit", primary: true, small: false, text: "Hand in" })}
    </div>
    ${handInConfirm}
  </div>`;
  qs(".q").addEventListener("input", () => (doing.dirty = true));
  qs(".q").addEventListener("change", () => (doing.dirty = true));
  setupInk(qs(".ink canvas"), () => { doing.dirtyInk = true; });
  const enable = formula => import("./formula-answer.js").then(({ enableFormulaInput }) => enableFormulaInput(formula))
    .catch(() => { formula.querySelector("[role=status]").textContent = "The formula editor could not load. Reload this page."; });
  root.querySelectorAll(".formula-answer").forEach(enable);
  const add = qs("#add-line");
  if (add) add.onclick = () => {
    const lines = qs("#working-lines");
    lines.insertAdjacentHTML("beforeend", workingLine({}, lines.children.length));
    enable(lines.lastElementChild.querySelector(".formula-answer"));
    lines.lastElementChild.querySelector("math-field").focus();
    add.disabled = lines.children.length >= 60;
  };
}

// Hand-in cannot be undone, so it asks first, in the page. `kind` is "submit" (answers) or "whole" (a whole paper).
export function askHandIn(kind) {
  const box = qs("#hand-in-confirm");
  const yes = box.querySelector('[data-action^="hand-in"]');
  yes.dataset.action = `hand-in:${kind}`;
  box.hidden = false;
  box.scrollIntoView({ block: "nearest" });
  yes.focus();
}
export const cancelHandIn = () => (qs("#hand-in-confirm").hidden = true);

export function clearInk() {
  const can = qs(".ink canvas");
  const ctx = can.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, can.width, can.height);
  doing.dirtyInk = false;
}

const attach = (id, file, index) =>
  api(`classes/${id}/answer/${index}?name=${encodeURIComponent(file.name)}`, file, true);

// Saves what the current homework screen shows: typed or chosen answer, new drawing, picked files.
export async function saveAnswer() {
  if (!doing.id || !qs(`[data-homework="${CSS.escape(doing.id)}"]`)) return false;
  if (qs("[data-homework]").dataset.locked === "true") return false;
  const { id, step } = doing;
  if (qs("[data-convert-formula][data-busy]")) throw Error("Wait for formula conversion before saving.");
  if (qs("math-field") && !customElements.get("math-field")) throw Error("Wait for the formula editor to load.");
  const formula = qs("math-field") && (await import("./formula-answer.js")).formulaLatex;
  const parts = [...root.querySelectorAll("[name=part]")];
  const body = qs("#formula-field") ? { text: formula(qs("#formula-field")) } : qs("#working-lines") ? { lines: [...root.querySelectorAll("[data-working-line]")].map(el => ({
    formula: formula(el.querySelector("math-field")), note: el.querySelector("[data-line-note]").value,
  })) } : parts.length
    ? { parts: parts.map((el) => el.value) }
    : root.querySelector("[name=multi]")
      ? { selected: [...root.querySelectorAll("[name=multi]:checked")].map((el) => Number(el.value)) }
      : { text: qs("[name=answer]")?.value ?? qs("[name=choice]:checked")?.value ?? "" };
  try {
    await api(`classes/${id}/answer/${step}`, body);
    if (doing.dirtyInk) {
      const blob = await new Promise((resolve) => qs(".ink canvas").toBlob(resolve, "image/png"));
      await attach(id, new File([blob], "working.png", { type: "image/png" }), step);
      doing.dirtyInk = false;
    }
    const files = qs("#paper");
    for (const f of files.files) await attach(id, f, step);
    clearFileUpload(files);
  } catch (e) {
    if (e.offline) throw Object.assign(Error(`Your answer to question ${step + 1} was not saved. Check your connection and try again.`), { offline: true });
    throw e;
  }
  doing.dirty = false;
  doing.saved = { key: savedKey(), at: "Saved " + new Date().toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }) };
  return true;
}

export async function handInWhole(c) {
  const files = qs("#whole").files;
  if (!files.length && !c.paper?.length) throw Error("Attach your answer files before handing in.");
  for (const f of files) await api(`classes/${c.id}/paper?name=${encodeURIComponent(f.name)}`, f, true);
}

// The student's answer, the correct answer and the solution for a question or one part. Correct options, model
// answers and solutions are only in the data for the tutor, or for the family once marks are released.
const labelled = (label, text, cls) =>
  `<div class="your-answer ${cls}"><span class="label">${label}</span>${richText(text, "answer-copy")}</div>`;
function answerBlock(q, item, text, chosen) {
  const choices = q.kind === "choice" || q.kind === "multi";
  return (choices && item === q ? readOnlyChoices(q, chosen, q.correct || null) : "") +
    (!choices && text ? labelled("Answer", q.kind === "math" ? `$${text}$` : text, "") : "") +
    (item.answer ? labelled("Correct answer", item.answer, "model") : "") +
    (item.solution ? labelled("Solution", item.solution, "solution") : "");
}
// Thumbs up / down once the answer is shown. The server sends `feedback` only to the student, for those questions.
function voteButtons(c, i) {
  const f = c.feedback?.[i];
  if (!f) return "";
  const vote = (v, icon, label) => iconButton(icon, label, { action: `vote-${v}:${i}`, fill: f.vote === v, attrs: `aria-pressed="${f.vote === v}"` });
  return `<div class="q-vote">${vote("up", "thumb_up", "Good question")}${vote("down", "thumb_down", "Report a problem with this question")}</div>`;
}
const autoChip = (label = "Marked automatically") =>
  `<span class="st auto" data-auto role="img" aria-label="${label}" title="${label}">${ms("auto_mode")}</span>`;
// A mark box: the form field while marking, or the released mark with its feedback.
function markSide(name, max, { markForm, draft, r, auto = null }) {
  if (markForm) {
    const chip = auto !== null ? autoChip(`Automatic mark, ${auto} out of ${max}`) : "";
    return `<div class="form mark-side"><label data-unit="/ ${max}">Mark<span class="sr"> out of ${max}</span> <small>half marks allowed</small>${chip}<input name="mark${name}" type="number" min="0" max="${max}" step="0.5" inputmode="decimal" value="${esc(draft?.mark ?? "")}" required></label><label>Feedback <small data-feedback-hint></small><textarea name="feedback${name}">${esc(draft?.feedback || "")}</textarea></label></div>`;
  }
  if (!r || r.mark === null || r.mark === undefined) return "";
  return `<div class="fb"><b><span>${r.feedback ? "Feedback" : "Mark"}</span><span class="mark num" aria-label="${r.mark} out of ${max}">${r.auto ? autoChip() : ""}${r.mark} <small>/ ${max}</small></span></b>${r.feedback ? richText(r.feedback, "feedback-copy") : ""}</div>`;
}

// One question with the answer and, once released, its mark, feedback, correct answer and solution together. A
// question with parts shows each part with its own answer and mark.
export function questionResult(c, i, { markForm = false, draft = null } = {}) {
  const q = c.questions[i];
  const a = c.answers[i];
  const r = c.review?.[i];
  const chosen = chosenOptions(q, a);
  const head = `<h3 class="sr">Question ${i + 1}</h3><div class="q-meta">${meta(kindIcons[q.kind], "", kinds[q.kind])}${meta("grade", q.marks, plural(q.marks, "mark"))}${q.parts?.length ? meta("format_list_numbered", q.parts.length, plural(q.parts.length, "part")) : ""}</div>${q.source ? `<p class="sub">Source · ${esc(q.source)}</p>` : ""}${richText(q.prompt, "prompt")}`;
  const files = a ? attachmentChips(c, a.files) : "";
  if (q.parts?.length) {
    const parts = q.parts
      .map((p, j) => `<div class="part" data-part="${j}"><div><div class="q-meta"><b>(${esc(p.label)})</b>${meta("grade", p.marks, plural(p.marks, "mark"))}</div>${richText(p.prompt, "prompt")}${answerBlock(q, p, a?.parts?.[j] || "", [])}</div>${markSide(`${i}-${j}`, p.marks, { markForm, draft: draft?.parts?.[j], r: r?.parts?.[j] })}</div>`)
      .join("");
    return `<div class="qr parted" data-question="${i}"><span class="n num" aria-hidden="true">${i + 1}</span><div>${head}${answerBlock(q, q, "", [])}${markSide(i, q.marks, { r })}${parts}${files}${voteButtons(c, i)}</div></div>`;
  }
  if (q.kind === "working") {
    const lines = reviewedLines(a, i, markForm, markForm ? draft : r);
    const criteria = (q.criteria || []).map((criterion,j) => `<div class="part"><b>${esc(criterion.prompt)}</b>${markSide(`${i}-${j}`,criterion.marks,{markForm,draft:draft?.criteria?.[j],r:r?.criteria?.[j]})}</div>`).join("");
    const overall = criteria && markForm ? `<label>Overall feedback (optional)<textarea name="overall${i}">${esc(draft?.feedback || "")}</textarea></label>` : markSide(i,q.marks,{markForm,draft,r});
    return `<div class="qr" data-question="${i}"><span class="n num">${i+1}</span><div>${head}${lines}${files}${answerBlock(q,q,"",[])}${criteria}${overall}${voteButtons(c, i)}</div></div>`;
  }
  const side = markSide(i, q.marks, { markForm, draft, r, auto: c.autoMarks?.[i] ?? null });
  return `<div class="qr" data-question="${i}"><span class="n num" aria-hidden="true">${i + 1}</span><div>${head}${answerBlock(q, q, a?.text || "", chosen)}${files}${voteButtons(c, i)}</div>${side}</div>`;
}

// ---------- Mistakes ----------
// A mistake is a question, or a part, of released homework that lost marks. Computed from the lessons on screen.
export function mistakesOf(classes) {
  const out = [];
  for (const c of classes) {
    if (c.state !== "marked" || !c.review) continue;
    c.questions.forEach((q, i) => {
      const r = c.review[i];
      if (!r) return;
      const item = { c, i, q, when: c.reviewedAt || c.date, subject: q.subject || c.subject || "", topic: q.topic || c.topic || "" };
      if (q.parts?.length) q.parts.forEach((p, j) => r.parts?.[j]?.mark < p.marks && out.push({ ...item, j }));
      else if (r.mark < q.marks) out.push(item);
    });
  }
  return out.sort((x, y) => y.when.localeCompare(x.when));
}

function mistakeCard(m, href) {
  const { c, i, q, j } = m;
  const a = c.answers[i];
  const part = j === undefined ? null : q.parts[j];
  const r = part ? c.review[i].parts[j] : c.review[i];
  const max = part ? part.marks : q.marks;
  const key = `${c.id}:${i}${part ? ":" + j : ""}`;
  return `<article class="mistake" data-mistake="${esc(key)}">
    <div class="mistake-h"><a href="${esc(href(c))}"><b>${esc(c.title)}</b></a><span class="mark num" aria-label="${r.mark} out of ${max}">${r.mark} <small>/ ${max}</small></span></div>
    <p class="sub">${meta("quiz", `${i + 1}${part ? ` (${part.label})` : ""}`, `Question ${i + 1}${part ? `, part (${part.label})` : ""}`)}${meta("event", shortDate(c.date), `Lesson ${longDate(c.date)}`)}${r.auto ? autoChip() : ""}</p>
    ${richText(q.prompt, "prompt")}${part ? `<div class="q-meta"><b>(${esc(part.label)})</b></div>${richText(part.prompt, "prompt")}` : ""}
    ${part ? answerBlock(q, part, a?.parts?.[j] || "", []) : answerBlock(q, q, a?.text || "", chosenOptions(q, a))}
    ${part && q.solution ? labelled("Solution", q.solution, "solution") : ""}
    ${r.feedback ? labelled("Feedback", r.feedback, "feedback") : ""}
  </article>`;
}

// Mistakes newest first, grouped by subject (with a count) and by topic where known. `href` links each to its lesson.
export function mistakesView(classes, href, level = 2) {
  const list = mistakesOf(classes);
  // Level 3 is a section of the tutor's student page, so its empty state is the compact one.
  if (!list.length) return emptyState({ art: "review", icon: "rule", title: "No mistakes to review", body: "Questions that lost marks appear here.", compact: level > 2 });
  const bySubject = new Map();
  for (const m of list) {
    if (!bySubject.has(m.subject)) bySubject.set(m.subject, new Map());
    const topics = bySubject.get(m.subject);
    if (!topics.has(m.topic)) topics.set(m.topic, []);
    topics.get(m.topic).push(m);
  }
  const h = `h${level}`, h2 = `h${level + 1}`;
  return [...bySubject].map(([subject, topics]) => {
    const s = subject ? subjectOf(subject) : { label: "Subject not recorded", icon: "category" };
    const count = [...topics.values()].reduce((n, items) => n + items.length, 0);
    return `<section class="sec mistakes" data-subject="${esc(subject)}"><${h} class="mistakes-h">${ms(s.icon)}${esc(s.label)}<span class="hcount num" aria-label="${plural(count, "mistake")}">${count}</span></${h}>
      ${[...topics].map(([topic, items]) => `${topic ? `<${h2} class="sub-h">${esc(topic)}</${h2}>` : ""}<div class="mistake-list">${items.map((m) => mistakeCard(m, href)).join("")}</div>`).join("")}</section>`;
  }).join("");
}

// Handed in or marked homework, read only. Parents see this too; the server withholds answers until release.
export function homeworkResult(c, { back, bare = false } = {}) {
  const total = scored(c);
  const head = bare ? `<div class="sec-h"><h2>Homework</h2>${stateChip(c)}</div>` : `<div class="crumb"><a href="${esc(back.href)}">${esc(back.label)}</a>${ms("chevron_right")}<span>${back.label === "Homework" ? esc(longDate(c.date)) : "Homework"}</span></div>
    <div class="sec-h title-row"><div><h1>${esc(c.title)}</h1><p class="sub">${c.questions.length ? meta("quiz", c.questions.length, plural(c.questions.length, "question")) : meta("attach_file", "File homework")}${c.submittedAt ? meta("outbox", shortDate(localDay(c.submittedAt)), `Handed in ${longDate(localDay(c.submittedAt))}`) : ""}${c.reviewedAt ? meta("check_circle", shortDate(localDay(c.reviewedAt)), `Marked ${longDate(localDay(c.reviewedAt))}`) : ""}${c.due ? meta("event", shortDate(c.due), `Due ${longDate(c.due)}`) : ""}</p></div>${stateChip(c)}</div>`;
  if (!c.questions.length) return `${head}
    <section class="sec"><h2>Homework files</h2>${fileList(c, c.materials.filter(f => !f.staffOnly))}</section>
    ${c.paper?.length ? `<section class="sec"><h2>Submitted files</h2>${fileList(c, c.paper)}</section>` : ""}
    ${c.fileFeedback ? `<section class="sec"><h2>Feedback</h2>${richText(c.fileFeedback)}</section>` : ""}`;
  const result =
    c.state === "marked"
      ? `<div class="result"><div class="score num" aria-label="${total} out of ${totalMarks(c)}">${total} <small>/ ${totalMarks(c)}</small></div></div>`
      : c.state === "handed_in"
        ? `<p class="hint">${ms("outbox")}<span>Handed in. Answers are locked while the tutor marks them.</span></p>`
        : "";
  const paper = (c.paper || []).length ? `<section class="sec"><h2>Whole paper</h2>${attachmentChips(c, c.paper)}</section>` : "";
  const questions = c.questions.length
    ? `<section class="sec questions">${c.questions.map((_, i) => questionResult(c, i)).join("")}</section>`
    : "";
  return `${head}${iconButton("download", "Download question PDF", { action: "worksheet", small: false })}${result}${paper}${questions}`;
}
