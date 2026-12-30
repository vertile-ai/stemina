// Lesson sections: teacher-defined question sets on a lesson (pre-class, in-class practice, after class or any name).
// Homework keeps its own section and workflow; here it is only a place in the order. The server checks who may do
// what (server.mjs "sections" and "section-answer"); this file only draws the screens.
import { createQuestionEditor, previewQuestion, readQuestions, renderCorrect } from "./assessment-editor.js";
import { api, attachmentChips, esc, hydrateRichText, iconButton, message, ms, readOnlyChoices, renderMarkdown, richText, root } from "./ui.js";

const PRESETS = ["Pre-class", "In-class practice", "After class", "Revision"];
export const customSections = (c) => (c.sections || []).filter((s) => s.kind === "questions");
const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");

// Print from the prompts alone. Neither a saved response nor an open solution belongs on the paper.
const printableSections = c => customSections(c).filter(s => s.questions.length);
export function lessonDownload(c) {
  const total = printableSections(c).reduce((sum, s) => sum + s.questions.length, 0);
  if (!total) return "";
  return `<div class="row-actions">${iconButton("download", "Download lesson PDF", { action: "lesson-pdf", text: "Download lesson PDF" })}
    <span class="sub">${count(total, "question")}</span></div>`;
}
function sectionDownload(s) {
  return s.questions.length ? iconButton("download", "Download question PDF for " + s.title, {
    action: "lesson-pdf", attrs: 'data-paper-id="' + esc(s.id) + '"',
  }) : "";
}
function paperQuestion(q, i) {
  const row = (label, text) => `<div class="paper-row"><b>${esc(label)}</b>${richText(text)}</div>`;
  return `<div class="paper-question"><b>${i + 1}.</b><div>${richText(q.prompt)}
    ${q.kind === "multi" ? "<em>Select all correct options.</em>" : ""}
    ${(q.options || []).map((option, j) => row(String.fromCharCode(65 + j) + ".", option)).join("")}
    ${(q.parts || []).map(part => row("(" + part.label + ")", part.prompt)).join("")}
  </div></div>`;
}
export function lessonPaper(c) {
  const sections = printableSections(c);
  if (!sections.length) return "";
  return `<article class="lesson-paper">
    <header class="paper-title"><div>STEMINA &nbsp; / &nbsp; LESSON QUESTIONS</div><strong>${esc(c.title)}</strong></header>
    ${sections.map(s => {
      const questions = s.questions.map(paperQuestion);
      return `<section class="paper-section" data-worksheet-group="${esc(s.id)}">
        <div class="paper-start">
          <div class="paper-heading"><strong>${esc(s.title)}</strong><span>${count(questions.length, "question")}</span></div>
          ${questions.shift()}
        </div>${questions.join("")}
      </section>`;
    }).join("")}
  </article>`;
}
export async function downloadLesson(c, button) {
  const sectionId = button.dataset.paperId;
  const paper = root.querySelector(".lesson-paper");
  const blocks = [...paper.querySelectorAll(".paper-section")]
    .filter(el => !sectionId || el.dataset.worksheetGroup === sectionId)
    .map(el => el.cloneNode(true));
  const title = sectionId ? c.title + " - " + blocks[0].querySelector(".paper-heading strong").textContent : c.title;
  // Keep the lesson title with the first question, even when the first section spans several pages.
  blocks[0].querySelector(".paper-start").prepend(paper.querySelector("header").cloneNode(true));
  button.disabled = true;
  button.querySelector(".ms").textContent = "hourglass_top";
  try {
    const { downloadWorksheet } = await import("./worksheet.js");
    await downloadWorksheet(title, blocks);
  } finally {
    button.disabled = false;
    button.querySelector(".ms").textContent = "download";
  }
}

// ---------- Family view ----------
const workingText = a => (a?.lines || []).map(line =>
  [line.formula && "$" + line.formula + "$", line.note].filter(Boolean).join(" ")).join("\n");
const given = text => text ? '<div class="sec-key"><b>Answer given</b>' + richText(text) + '</div>' : "";
function answerInput(s, q, i, a) {
  const name = "sec-" + s.id + "-" + i;
  if (q.kind === "blank")
    return '<label class="field">Fill in the blank<input name="' + esc(name) + '" aria-label="Fill in the blank" autocomplete="off" value="' + esc(a?.text || "") + '"></label>';
  if (q.kind === "choice")
    return '<div class="sec-choices">' + q.options.map((o) => '<label class="check"><input type="radio" name="' + esc(name) + '" value="' + esc(o) + '"' + (a?.text === o ? " checked" : "") + ">" + richText(o, "option-copy") + "</label>").join("") + "</div>";
  if (q.kind === "multi")
    return '<div class="sec-choices">' + q.options.map((o, k) => '<label class="check"><input type="checkbox" name="' + esc(name) + '" value="' + k + '"' + (a?.selected?.includes(k) ? " checked" : "") + ">" + richText(o, "option-copy") + "</label>").join("") + "</div>";
  return '<label class="sec-answer"><span class="sr">Your answer to question ' + (i + 1) + '</span><textarea name="' + esc(name) + '" rows="3" placeholder="Your answer or final result">' + esc(q.kind === "working" ? workingText(a) : a?.text || "") + "</textarea></label>";
}
function attachments(c, a, student, s, q) {
  return '<div class="section-media"><div data-attachments>' + attachmentChips(c, a?.files || []) + '</div>' +
    (student ? '<div class="row-actions">' +
      iconButton("draw", "Draw a diagram", { text: a?.diagramCount ? `Draw · ${a.diagramCount} saved` : "Draw", href: `#/diagram/${c.id}/${s.id}/${q.id}`, attrs: "data-draw" }) +
      iconButton("image", "Attach an image", { text: "Image", track: "section.image", attrs: "data-image" }) +
      '<input hidden type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose an image"><span class="saved" role="status"></span></div>' : "") + '</div>';
}
function keyBlock(q) {
  const parts = [];
  if (q.correct?.length) parts.push('<div class="sec-key"><b>Correct answer</b>' + q.correct.map(i => richText(q.options[i])).join("") + "</div>");
  if (q.answer) parts.push('<div class="sec-key"><b>Answer</b>' + richText(q.answer) + "</div>");
  if (q.solution) parts.push('<div class="sec-key"><b>Solution</b>' + richText(q.solution) + "</div>");
  return parts.length ? '<details class="sec-solution"><summary data-track="family.section_solution">' + ms("lightbulb") + "Show answer</summary>" + parts.join("") + "</details>" : "";
}
function partFields(q, a, student, solutions) {
  return q.parts.map((part, j) => {
    const label = "(" + esc(part.label) + ")";
    const value = a?.parts?.[j] || "";
    const field = student
      ? '<label class="sec-answer"><span class="sr">Your answer to ' + label + '</span><textarea name="part" data-part="' + j + '" rows="3" placeholder="Your answer">' + esc(value) + '</textarea></label>'
      : given(value);
    return '<div class="part"><b>' + label + '</b>' + richText(part.prompt, "prompt") + field + (solutions ? keyBlock(part) : "") + '</div>';
  }).join("");
}
function response(q, a) {
  if (q.parts?.length) return partFields(q, a, false, false);
  if (q.kind === "choice" || q.kind === "multi")
    return readOnlyChoices(q, a ? (q.kind === "multi" ? a.selected || [] : q.options.includes(a.text) ? [q.options.indexOf(a.text)] : []) : [], q.correct || null);
  return given(q.kind === "working" ? workingText(a) : a?.text);
}
// Where each one-question-per-page section was left, so a redraw (after "Save answers", say) stays on the same question.
const position = new Map();
const posKey = (c, s) => c.id + "/" + s.id;
const single = (s) => s.display === "single" && s.questions.length > 0;
function pager(c, s, at) {
  const answered = (i) => hasAnswerData(s.answers?.[i]);
  const steps = s.questions.map((_, i) => '<button type="button" data-track="family.section_step" class="step' + (answered(i) ? " done" : "") + (i === at ? " cur" : "") + '" data-sec-step="' + i + '" aria-label="Question ' + (i + 1) + ", " + (i === at ? "current" : answered(i) ? "answered" : "not answered") + '"' + (i === at ? ' aria-current="step"' : "") + ">" + (i + 1) + "</button>").join("");
  return '<div class="sec-pager"><div class="steps" aria-label="Questions in ' + esc(s.title) + '">' + steps + '</div><p class="steps-key" data-sec-counter role="status" aria-live="polite">Question ' + (at + 1) + " of " + s.questions.length + "</p></div>";
}
function pagerFoot(s, at) {
  const n = s.questions.length;
  return '<div class="hw-foot sec-foot"><button type="button" class="btn" data-track="family.section_prev" data-sec-nav="prev"' + (at === 0 ? " disabled" : "") + ' aria-label="Previous question">' + ms("arrow_back") + 'Previous</button><span class="saved" data-sec-saved role="status" aria-live="polite"></span>' +
    '<button type="button" class="btn" data-track="family.section_next" data-sec-nav="next"' + (at >= n - 1 ? " disabled" : "") + ' aria-label="Next question">Next' + ms("arrow_forward") + "</button></div>";
}
const hasAnswerData = (a) => !!a && !!(a.files?.length || a.text?.trim() || a.selected?.length || a.lines?.length || a.parts?.some?.((p) => p));
/** One teacher-defined section on the lesson page. The student types answers; a parent reads. */
export function familySection(c, s, role) {
  const student = role === "student";
  const paged = single(s);
  lastLesson = c;
  wireSectionPager();
  const at = paged ? Math.min(position.get(posKey(c, s)) || 0, s.questions.length - 1) : 0;
  const items = s.questions.map((q, i) => {
    const a = s.answers?.[i];
    const body = q.parts?.length ? partFields(q, a, student, s.solutions)
      : student ? answerInput(s, q, i, a) : response(q, a);
    return '<li data-q="' + i + '"' + (paged && i !== at ? " hidden" : "") + ">" + (paged ? '<p class="sec-qno"><b>Question ' + (i + 1) + "</b> · " + count(q.marks ?? 1, "mark") + "</p>" : "") + richText(q.prompt, student && q.kind === "blank" ? "prompt fill-in" : "prompt") + body + attachments(c, a, student && !["choice", "multi"].includes(q.kind), s, q) + (s.solutions ? keyBlock(q) : "") + "</li>";
  }).join("");
  const facts = count(s.questions.length, "question") + (student && s.questions.length ? " · " + s.answered + " answered" : "");
  return '<section class="box lesson-section' + (paged ? " paged" : "") + '" data-subject="' + esc(c.subject) + '" data-section="' + esc(s.id) + '"' + (paged ? ' data-at="' + at + '"' + (student ? ' data-student="true"' : "") : "") + '><div class="sec-h"><h2>' + esc(s.title) + '</h2><span class="sub">' + esc(facts) + "</span>" + sectionDownload(s) + "</div>" +
    (paged ? pager(c, s, at) : "") +
    (s.questions.length ? '<ol class="sec-questions">' + items + "</ol>" : '<p class="sub">No questions yet.</p>') +
    (paged ? pagerFoot(s, at) : "") +
    (student && s.questions.length ? '<div class="row-actions">' + iconButton("save", "Save answers", { action: "section-save:" + s.id, text: "Save answers", small: false }) + "</div>" : "") +
    "</section>";
}
/** The answers typed in one section, as the requests that save them (only the ones that changed). */
export function changedAnswers(c, sectionId) {
  const s = customSections(c).find((x) => x.id === sectionId);
  const box = root.querySelector('[data-section="' + CSS.escape(sectionId) + '"]');
  if (!s || !box) return [];
  const out = [];
  s.questions.forEach((q, i) => {
    const name = "sec-" + s.id + "-" + i;
    const old = s.answers?.[i] || {};
    if (q.parts?.length) {
      const parts = [...box.querySelectorAll('li[data-q="' + i + '"] textarea[data-part]')].map(input => input.value);
      if (parts.some((value, j) => value !== (old.parts?.[j] || ""))) out.push({ index: i, parts });
    } else if (q.kind === "multi") {
      const selected = [...box.querySelectorAll('input[name="' + CSS.escape(name) + '"]:checked')].map((x) => Number(x.value));
      if (JSON.stringify(selected) !== JSON.stringify(old.selected || [])) out.push({ index: i, selected });
    } else if (q.kind === "choice") {
      const text = box.querySelector('input[name="' + CSS.escape(name) + '"]:checked')?.value || "";
      if (text !== (old.text || "")) out.push({ index: i, text });
    } else {
      const input = box.querySelector('[name="' + CSS.escape(name) + '"]');
      const text = input.value;
      if (q.kind === "working") {
        // A table or code block needs its line breaks and indentation to survive as one Markdown value.
        const lines = input.parentElement.querySelector(".answer-block") ? [text] : text.split("\n");
        if (text !== workingText(old)) out.push({ index: i, lines: lines.filter(note => note.trim()).map(note => ({ note })) });
      } else if (text !== (old.text || "")) out.push({ index: i, text });
    }
  });
  return out;
}
export async function saveSectionAnswers(c, sectionId) {
  const changes = changedAnswers(c, sectionId);
  const s = customSections(c).find((x) => x.id === sectionId);
  for (const change of changes) {
    await api("classes/" + c.id + "/section-answer/" + sectionId, { ...change, questionId: s.questions[change.index].id });
    // Remember what was saved, so the next save sends only what changed after it.
    const { index, ...saved } = change;
    if (s) { s.answers = s.answers || []; s.answers[index] = { ...(s.answers[index] || {}), ...saved }; }
  }
  if (s && changes.length) {
    s.answered = s.answers.filter(hasAnswerData).length;
    const facts = root.querySelector('[data-section="' + CSS.escape(sectionId) + '"] .sec-h .sub');
    if (facts) facts.textContent = count(s.questions.length, "question") + " · " + s.answered + " answered";
  }
  return changes.length;
}

// ---------- One question per page ----------
// The same pager as the homework screens (numbered steps, previous/next), drawn in place: every question of the section
// is already on the page and only the current one is shown, so what the student typed stays where it is while they move.
let lastLesson = null;
const getLesson = () => lastLesson;
let saving = Promise.resolve();
const timers = new Map();
function showQuestion(box, at) {
  const items = [...box.querySelectorAll(".sec-questions > li")];
  at = Math.max(0, Math.min(at, items.length - 1));
  items.forEach((li, i) => { li.hidden = i !== at; });
  box.dataset.at = String(at);
  box.querySelectorAll("[data-sec-step]").forEach((b) => {
    const on = Number(b.dataset.secStep) === at;
    b.classList.toggle("cur", on);
    if (on) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    b.setAttribute("aria-label", "Question " + (Number(b.dataset.secStep) + 1) + ", " + (on ? "current" : b.classList.contains("done") ? "answered" : "not answered"));
  });
  box.querySelector("[data-sec-counter]").textContent = "Question " + (at + 1) + " of " + items.length;
  box.querySelector('[data-sec-nav="prev"]').disabled = at === 0;
  box.querySelector('[data-sec-nav="next"]').disabled = at >= items.length - 1;
  const c = getLesson();
  if (c) position.set(c.id + "/" + box.dataset.section, at);
}
function markDone(box) {
  const c = getLesson();
  const s = c && customSections(c).find((x) => x.id === box.dataset.section);
  if (!s) return;
  s.questions.forEach((q, i) => {
    const name = "sec-" + s.id + "-" + i;
    const li = box.querySelector('.sec-questions > li[data-q="' + i + '"]');
    const filled = ["multi", "choice"].includes(q.kind) ? !!li.querySelector('input[name="' + CSS.escape(name) + '"]:checked')
      : !!s.answers?.[i]?.files?.length || [...li.querySelectorAll("textarea, input[name]")].some(el => el.value.trim());
    box.querySelector('[data-sec-step="' + i + '"]')?.classList.toggle("done", filled);
  });
  const facts = box.querySelector(".sec-h .sub");
  if (facts && box.dataset.student === "true") facts.textContent = count(s.questions.length, "question") + " · " + box.querySelectorAll(".sec-pager .step.done").length + " answered";
}
/** Saves the section's changed answers now (the student only), one save at a time, and says so beside the buttons. */
function autosave(box) {
  const c = getLesson();
  if (!c || box.dataset.student !== "true") return saving;
  const id = box.dataset.section;
  clearTimeout(timers.get(id));
  saving = saving.then(async () => {
    const status = box.querySelector("[data-sec-saved]");
    try {
      const n = await saveSectionAnswers(c, id);
      if (n && status) status.textContent = "Saved";
    } catch (error) {
      if (status) status.textContent = "Not saved. Check your connection.";
      message("Your answer was not saved. " + error.message);
    }
  });
  return saving;
}
// A diagram has its own page. Preserve every input on the lesson before replacing it.
export async function saveBeforeDrawing() {
  for (const timer of timers.values()) clearTimeout(timer);
  await saving;
  for (const box of root.querySelectorAll(".lesson-section[data-section]"))
    await saveSectionAnswers(getLesson(), box.dataset.section);
}
export function returnToQuestion(sectionId, questionId) {
  const box = root.querySelector(`.lesson-section[data-section="${CSS.escape(sectionId)}"]`);
  if (!box) return;
  const s = customSections(getLesson()).find(s => s.id === sectionId);
  const index = s.questions.findIndex(q => q.id === questionId);
  if (index < 0) return;
  if (single(s)) showQuestion(box, index);
  box.querySelector(`li[data-q="${index}"]`).scrollIntoView({ block: "center" });
}
let wired = false;
/** Wires the pager and the autosave once; the screens are redrawn inside the same root. */
export function wireSectionPager() {
  if (wired) return;
  wired = true;
  root.addEventListener("click", async (e) => {
    const media = e.target.closest(".section-media");
    if (media && e.target.closest("[data-image]")) {
      const c = getLesson();
      const box = media.closest("[data-section]");
      const s = customSections(c).find(s => s.id === box.dataset.section);
      const index = Number(media.closest("li[data-q]").dataset.q);
      const status = media.querySelector("[role=status]");
      const upload = async file => {
        status.textContent = "Uploading…";
        try {
          const url = "classes/" + c.id + "/section-answer/" + s.id + "?question=" + encodeURIComponent(s.questions[index].id) + "&name=" + encodeURIComponent(file.name);
          const saved = await api(url, file, true);
          const files = (s.answers[index].files ??= []);
          files.push(saved);
          media.querySelector("[data-attachments]").innerHTML = attachmentChips(c, files);
          status.textContent = "Attached";
          if (single(s)) markDone(box);
          else box.querySelector(".sec-h .sub").textContent = count(s.questions.length, "question") + " · " + s.answers.filter(hasAnswerData).length + " answered";
        } catch (error) {
          status.textContent = "Upload failed";
          throw error;
        }
      };
      const input = media.querySelector("input");
      input.onchange = () => {
        if (input.files.length) upload(input.files[0]).catch(error => message(error.message));
        input.value = "";
      };
      input.click();
      return;
    }
    const b = e.target.closest("[data-sec-nav], [data-sec-step]");
    const box = b?.closest(".lesson-section.paged");
    if (!b || !box) return;
    const now = Number(box.dataset.at || 0);
    const to = b.dataset.secStep !== undefined ? Number(b.dataset.secStep) : now + (b.dataset.secNav === "next" ? 1 : -1);
    if (to === now) return;
    showQuestion(box, to);
    box.querySelector('.sec-questions > li:not([hidden]) :is(textarea:not([hidden]), [contenteditable]:not([hidden]), input)')?.focus({ preventScroll: true });
    await autosave(box);
  });
  const later = (e) => {
    const box = e.target.closest?.(".lesson-section.paged");
    if (!box || e.target.type === "file") return;
    markDone(box);
    if (box.dataset.student !== "true") return;
    const status = box.querySelector("[data-sec-saved]");
    if (status) status.textContent = "";
    clearTimeout(timers.get(box.dataset.section));
    timers.set(box.dataset.section, setTimeout(() => autosave(box), 1500));
  };
  root.addEventListener("input", later);
  root.addEventListener("change", later);
}

// ---------- Teacher editor ----------
function foldEditor(el) {
  const fold = document.createElement("details");
  fold.className = "q-fold";
  fold.innerHTML = '<summary data-track="teacher.section_question_fold"><span class="q-sum-prompt"></span>' + ms("expand_more") + '</summary><div class="q-fold-body"></div>';
  fold.lastElementChild.append(...el.childNodes);
  el.append(fold);
  const sync = () => {
    const prompt = el.querySelector("[name=prompt]")?.value.trim() || "Untitled question";
    fold.querySelector(".q-sum-prompt").textContent = (prompt.length > 110 ? prompt.slice(0, 110) + "…" : prompt);
  };
  el.addEventListener("input", sync);
  sync();
  return fold;
}
// A question with parts (from the question bank or written elsewhere) cannot be edited here; it is kept as it is.
function fixedQuestion(q) {
  const el = document.createElement("fieldset");
  el.className = "q-edit q-bank";
  el.bankQuestion = q;
  const body = q.parts?.length ? partFields(q, null, false, true) : q.options?.length ? response(q, null) : "";
  el.innerHTML = '<div class="q-line">' + richText(q.prompt, "prompt") + '</div>' + body + keyBlock(q) + '<small class="sub">' + (q.parts?.length ? count(q.parts.length, "part") + " · " : "") + count(q.marks, "mark") + ' · kept as written</small><div class="row-actions"><button type="button" class="btn ghost" data-action="remove" aria-label="Remove question">' + ms("delete") + "</button></div>";
  return el;
}
async function addQuestion(list, q = null, open = false) {
  if (q?.parts?.length || q?.bankId) {
    list.append(fixedQuestion(q));
    return;
  }
  const el = createQuestionEditor(renderMarkdown, true);
  const fold = foldEditor(el);
  list.append(el);
  if (q) {
    el.querySelector("[name=kind]").value = q.kind || "short";
    el.querySelector("[name=marks]").value = q.marks ?? 1;
    el.querySelector("[name=prompt]").value = q.prompt || "";
    el.querySelector("[name=options]").value = (q.options || []).join("\n");
    el.querySelector("[name=answer]").value = q.answer || "";
    el.querySelector("[name=criteria]").value = (q.criteria || []).map((x) => x.marks + " " + x.prompt).join("\n");
    el.querySelector("[name=solution]").value = q.solution || "";
    el.querySelector("[name=kind]").dispatchEvent(new Event("change"));
    renderCorrect(el, (q.correct || []).map((i) => q.options?.[i]).filter(Boolean));
    el.dispatchEvent(new Event("input"));
  }
  if (open) {
    fold.open = true;
    previewQuestion(el);
    el.querySelector("[name=prompt]").focus();
  }
}
function sectionCard(s) {
  const homework = s.kind === "homework";
  const moves = iconButton("arrow_upward", "Move section up", { attrs: 'data-sec="up"' }) + iconButton("arrow_downward", "Move section down", { attrs: 'data-sec="down"' });
  if (homework)
    return '<div class="box lesson-section" data-sec-id="homework" data-kind="homework"><div class="sec-h"><h3>' + ms("assignment") + " Homework</h3>" + '<div class="row-actions">' + moves + '</div></div><p class="sub">Set, collected and marked in the Homework section below.</p></div>';
  const answered = s.answered ? '<p class="sub">' + ms("edit_note") + " " + s.answered + " of " + count(s.questions.length, "question") + " answered by the student</p>" : "";
  return '<div class="box lesson-section" data-sec-id="' + esc(s.id || "") + '" data-kind="questions"><div class="sec-h"><label class="sec-title">Section name<input name="section-title" maxlength="80" required value="' + esc(s.title) + '"></label>' +
    '<div class="row-actions">' + sectionDownload(s) + moves + iconButton("delete", "Remove section", { attrs: 'data-sec="remove"' }) + "</div></div>" +
    '<label class="sec-display">How the student sees the questions<select name="section-display"><option value="all"' + (s.display === "single" ? "" : " selected") + '>All questions on one page</option><option value="single"' + (s.display === "single" ? " selected" : "") + '>One question per page (previous / next, answers saved as they go)</option></select></label>' +
    '<label class="check"><input type="checkbox" name="section-solutions"' + (s.solutions ? " checked" : "") + "> Show answers and solutions to the student and parents</label>" + answered +
    '<div data-q-list></div><div class="row-actions">' + iconButton("add", "Add a question", { attrs: 'data-sec="add-question"', text: "Add a question", small: false }) +
      iconButton("inventory_2", "Add from the question bank", { attrs: 'data-sec="bank"', text: "Question bank", small: false }) + "</div></div>";
}
/** The sections panel on a saved lesson's write-up page. */
export function sectionsPanel(c) {
  if (!c?.id) return "";
  return '<section class="sec form" id="sections-section"><div class="sec-h"><h2>Lesson sections</h2><div class="row-actions">' +
    '<label class="sr" for="section-preset">New section</label><select id="section-preset">' + PRESETS.map((p) => "<option>" + esc(p) + "</option>").join("") + '<option value="">Custom name…</option></select>' +
    iconButton("playlist_add", "Add section", { attrs: 'data-sec="add"', text: "Add section", small: false }) + "</div></div>" +
    '<p class="sub">Question sets the student and parents see with this lesson, in this order. Only you can edit them. Saving does not send an email.</p>' +
    '<div data-lesson-download></div><p class="sub paper-hint">Save sections to include your changes in the PDF.</p>' +
    '<form id="sections-form" class="form" novalidate><div data-section-list></div></form>' +
    '<div class="row-actions">' + iconButton("save", "Save sections", { attrs: 'data-sec="save"', text: "Save sections", primary: true, small: false }) + "</div></section>";
}
let current = null;
async function drawSections(c) {
  const list = root.querySelector("#sections-section [data-section-list]");
  if (!list) return;
  root.querySelector("[data-lesson-download]").innerHTML = lessonDownload(c);
  root.querySelector(".lesson-paper")?.remove();
  root.insertAdjacentHTML("beforeend", lessonPaper(c));
  list.innerHTML = (c.sections || [{ id: "homework", kind: "homework" }]).map(sectionCard).join("");
  for (const s of customSections(c)) {
    const box = list.querySelector('[data-sec-id="' + CSS.escape(s.id) + '"] [data-q-list]');
    for (const [i, q] of s.questions.entries()) {
      await addQuestion(box, q);
      const el = box.lastElementChild;
      el.dataset.questionId = q.id;
      const a = s.answers?.[i];
      if (hasAnswerData(a)) {
        el.dataset.answered = "true";
        el.insertAdjacentHTML("beforeend", '<details class="sec-solution student-response"><summary data-track="teacher.section_response">' + ms("expand_more") + 'Student response</summary>' +
          response(q, a) + attachmentChips(c, a.files || []) + '</details>');
      }
    }
  }
  await hydrateRichText();
}
function readSectionsForm() {
  return [...root.querySelectorAll("#sections-section [data-sec-id]")].map((box) => box.dataset.kind === "homework"
    ? { id: "homework", kind: "homework" }
    : { ...(box.dataset.secId ? { id: box.dataset.secId } : {}), kind: "questions", title: box.querySelector("[name=section-title]").value.trim(),
        solutions: box.querySelector("[name=section-solutions]").checked, display: box.querySelector("[name=section-display]").value, questions: readQuestions(box).map((q, i) => ({
          ...q, id: box.querySelectorAll("fieldset.q-edit")[i].dataset.questionId || null,
        })) });
}
const dirty = () => root.querySelector("#sections-section")?.setAttribute("data-dirty", "true");
export async function mountSections(c, openBank) {
  const panel = root.querySelector("#sections-section");
  if (!panel) return;
  current = c;
  await drawSections(c);
  panel.addEventListener("input", dirty);
  panel.addEventListener("change", dirty);
  panel.addEventListener("invalid", (e) => { const fold = e.target.closest("details.q-fold"); if (fold) fold.open = true; }, true);
  panel.addEventListener("click", async (e) => {
    const remove = e.target.closest('[data-action="remove"]');
    if (remove) {
      e.stopPropagation();
      const el = remove.closest("fieldset");
      if (el.dataset.answered && !window.confirm("Remove this question and its saved student response?")) return;
      el.remove();
      dirty();
      return;
    }
    const button = e.target.closest("[data-sec]");
    if (!button) return;
    const action = button.dataset.sec;
    const card = button.closest("[data-sec-id]");
    try {
      if (action === "add") {
        let title = root.querySelector("#section-preset").value;
        if (!title) title = (window.prompt("Section name") || "").trim();
        if (!title) return;
        const list = panel.querySelector("[data-section-list]");
        const homework = list.querySelector('[data-kind="homework"]');
        homework.insertAdjacentHTML("beforebegin", sectionCard({ kind: "questions", title, questions: [], solutions: false }));
        dirty();
        return homework.previousElementSibling.querySelector("[name=section-title]").focus();
      }
      if (action === "up" && card.previousElementSibling) { card.previousElementSibling.before(card); return dirty(); }
      if (action === "down" && card.nextElementSibling) { card.nextElementSibling.after(card); return dirty(); }
      if (action === "remove") {
        if (!window.confirm("Remove this section and its questions? Saved answers in it are removed when you save.")) return;
        card.remove();
        return dirty();
      }
      if (action === "add-question") { dirty(); return addQuestion(card.querySelector("[data-q-list]"), null, true); }
      if (action === "bank") {
        const list = card.querySelector("[data-q-list]");
        return openBank(list, questions => {
          list.append(...questions.map(fixedQuestion));
          dirty();
          hydrateRichText();
        });
      }
      if (action === "save") {
        const form = panel.querySelector("#sections-form");
        for (const el of form.querySelectorAll("input, textarea, select")) if (!el.checkValidity()) { const fold = el.closest("details.q-fold"); if (fold) fold.open = true; el.reportValidity(); return; }
        button.disabled = true;
        const { sections } = await api("classes/" + current.id + "/sections", { sections: readSectionsForm() });
        current.sections = sections;
        panel.removeAttribute("data-dirty");
        await drawSections(current);
        message("Sections saved.");
      }
    } catch (error) {
      message(error.message);
    } finally {
      button.disabled = false;
    }
  });
}
