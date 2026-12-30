// The same authoring controls run in Classes and Play.
const kinds = { choice: "Single choice", multi: "Multiple select", short: "Short response", extended: "Extended response" };
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
function assessmentFields(saved) {
  const select = (name, label, items) => `<label>${label}<select name="${name}">${items.map(([value, text]) => `<option value="${value}"${saved?.[name] === value ? " selected" : ""}>${text}</option>`).join("")}</select></label>`;
  return select("assessmentType", "Assessment type", [["homework", "Homework"], ["test", "Test"], ["exam", "Exam"]]) +
    select("reviewMode", "When can students review their answers?", [["final", "After marks are released"], ["immediate", "After submitting each answer"]]);
}
let editorCount = 0;
export function createQuestionEditor(renderMarkdown, mathInput = false) {
  const el = document.createElement("fieldset");
  const uid = `q${++editorCount}`;
  el.className = "q-edit";
  el.innerHTML = `<div class="grid2"><label>Question type<select name="kind">${Object.entries(mathInput ? { ...kinds, working: "Show your working", math: "Math fill-in", blank: "Fill in the blank" } : kinds).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
    <label>Maximum marks<input name="marks" type="number" min="1" max="100" value="1" required></label></div>
    <label>Question prompt<textarea name="prompt" required></textarea></label>
    <label data-for="choices">Choices <small>One per line</small><textarea name="options" required></textarea></label>
    <div class="correct-picks" data-for="choices" role="group" aria-labelledby="${uid}-correct"><p class="pick-h" id="${uid}-correct"></p><div data-correct-list></div></div>
    <label data-for="written">Correct answer <small>Optional. Shown with the marks.</small><textarea name="answer"></textarea></label>
    <label data-for="criteria" hidden>Scoring criteria <small>Optional. One per line, starting with the marks, e.g. 2 Apply an exponent law. Marks must add up to the maximum.</small><textarea name="criteria"></textarea></label>
    <label>Solution <small>Optional. Shown with the marks.</small><textarea name="solution"></textarea></label>
    <div class="question-preview"><p class="preview-label">Preview</p><div data-question-preview class="prompt-preview"></div><div data-question-options class="preview-options"></div></div>
    <div class="row-actions"><button type="button" class="btn ghost ib" data-action="remove" aria-label="Remove question" title="Remove question"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg></button></div>`;
  el.dataset.uid = uid;
  el.querySelector("select").onchange = () => {
    updateQuestionFields(el);
    previewQuestion(el);
  };
  el.renderMarkdown = renderMarkdown;
  el.addEventListener("input", (e) => {

    if (e.target.name === "options") renderCorrect(el);
    if (e.target.dataset.correct !== undefined) checkCorrect(el);
    previewQuestion(el);
  });
  updateQuestionFields(el);
  previewQuestion(el);

  return el;
}
const hasChoices = (el) => ["choice", "multi"].includes(el.querySelector("[name=kind]").value);
const editorOptions = (el) => el.querySelector("[name=options]").value.split("\n").map((v) => v.trim()).filter(Boolean);
function updateQuestionFields(el) {
  const choices = hasChoices(el);
  el.querySelector("[name=options]").required = choices;
  for (const part of el.querySelectorAll("[data-for=choices]")) part.hidden = !choices;
  el.querySelector("[data-for=written]").hidden = choices;
  el.querySelector("[data-for=criteria]").hidden = el.querySelector("[name=kind]").value !== "working";
  const blank = el.querySelector("[name=kind]").value === "blank";
  el.querySelector("[name=answer]").required = blank;
  el.querySelector("[data-for=written] small").textContent = blank
    ? "Put □ in the prompt. Enter one accepted answer per line. Chemical symbols are case-sensitive."
    : "Optional. Shown with the marks.";
  renderCorrect(el);
}
// Ticks for the correct option (single answer) or options (multiple answer), one per choice line. Ticks follow the
// option text when the choices are edited.
function renderCorrect(el, ticked = null) {
  const multi = el.querySelector("[name=kind]").value === "multi";
  const keep = ticked ?? [...el.querySelectorAll("[data-correct]:checked")].map((x) => x.dataset.text);
  el.querySelector(".pick-h").textContent = multi ? "Correct answers, tick every one" : "Correct answer";
  const options = editorOptions(el);
  el.querySelector("[data-correct-list]").innerHTML = options.length
    ? options.map((option, i) => `<label class="check"><input type="${multi ? "checkbox" : "radio"}" name="${el.dataset.uid}-correct" value="${i}" data-correct data-text="${esc(option)}" ${keep.includes(option) ? "checked" : ""}${!multi && hasChoices(el) ? " required" : ""}>${esc(option)}</label>`).join("")
    : `<p class="hint-text">Write the choices first.</p>`;
  checkCorrect(el);
}
function checkCorrect(el) {
  const boxes = [...el.querySelectorAll("[data-correct]")];
  const multi = el.querySelector("[name=kind]").value === "multi";
  boxes[0]?.setCustomValidity(multi && hasChoices(el) && !boxes.some((b) => b.checked) ? "Tick every correct option." : "");
}
async function previewQuestion(el) {
  const promptTarget = el.querySelector("[data-question-preview]");
  const optionsTarget = el.querySelector("[data-question-options]");
  const revision = (el._previewRevision || 0) + 1;
  el._previewRevision = revision;
  promptTarget.replaceChildren();
  optionsTarget.replaceChildren();
  const prompt = el.querySelector("[name=prompt]").value.trim();
  if (prompt) {
    const rendered = await el.renderMarkdown(prompt);
    if (revision !== el._previewRevision) return;
    promptTarget.append(rendered);
    // Keep the folded lesson question readable when its prompt contains formulas.
    if (el.closest("#sections-section")) el.querySelector(".q-sum-prompt").replaceChildren(rendered.cloneNode(true));
  }
  if (!hasChoices(el)) return;
  const options = editorOptions(el);
  if (!options.length) return;
  const list = document.createElement("ol");
  for (const option of options) {
    const item = document.createElement("li");
    item.append(await el.renderMarkdown(option));
    list.append(item);
  }
  if (revision !== el._previewRevision) return;
  optionsTarget.append(list);
  if (el.querySelector(".q-fold")) {
    el.querySelectorAll("[data-correct]").forEach((input, i) => {
      if (options[i].includes("$")) input.nextSibling.replaceWith(list.children[i].firstElementChild.cloneNode(true));
    });
  }
}

function readQuestions(form) {
  return [...form.querySelectorAll("fieldset.q-edit")].map((el) => {
    if (el.bankQuestion) return el.bankQuestion;
    const choices = hasChoices(el);
    return {
      kind: el.querySelector("[name=kind]").value,
      prompt: el.querySelector("[name=prompt]").value,
      marks: el.querySelector("[name=marks]").value,
      options: choices ? editorOptions(el) : [],
      ...(choices ? { correct: [...el.querySelectorAll("[data-correct]:checked")].map((x) => Number(x.value)) } : { answer: el.querySelector("[name=answer]").value }),
      ...(el.querySelector("[name=kind]").value === "working" ? {
        criteria: el.querySelector("[name=criteria]").value.split("\n").map(s => s.trim()).filter(Boolean).map(s => {
          const [marks, ...words] = s.split(/\s+/);
          return { marks, prompt: words.join(" ") };
        }),
      } : {}),
      solution: el.querySelector("[name=solution]").value,
    };
  });
}

export { assessmentFields, previewQuestion, readQuestions, renderCorrect };
