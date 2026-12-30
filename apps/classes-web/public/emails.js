// Tutor screens: Emails (the emails Classes sends for the tutor) and the class reminder editor: subject and blocks
// with {{variable}} merge tags, a live server-rendered preview, a test send and the sending settings.
import { api, clock, esc, iconButton, message, meta, ms, plural, root, shortDate, subjectOf, weekday } from "./ui.js";

const KEY = "class_reminder";
const BLOCKS = {
  heading: { icon: "title", name: "Heading" },
  text: { icon: "notes", name: "Text" },
  details: { icon: "event", name: "Class details" },
  button: { icon: "smart_button", name: "Button" },
  divider: { icon: "horizontal_rule", name: "Divider" },
};
const chevron = () => ms("chevron_right").replace('class="ms', 'class="ms go');
const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";
const className = (subject) => (subject ? `${subjectOf(subject).label} class` : "Class");

// ---------- Emails ----------
export async function emailsPage() {
  const { templates } = await api("emails");
  const row = (t) => {
    const facts = t.enabled
      ? meta("schedule", `${t.hoursBefore} h before`, `Sent ${plural(t.hoursBefore, "hour")} before class`)
      : meta("notifications_off", "Off");
    return `<a class="row email-row" href="#/emails/${esc(t.key)}">${ms("notifications_active")}<div><b>${esc(t.name)}</b><small>${facts}</small></div>${chevron()}</a>`;
  };
  root.innerHTML = `<h1>Emails</h1><p class="sub">Emails Classes sends for you. Edit each one to sound like you.</p>
    <div class="rows">${templates.map(row).join("")}</div>`;
}

// ---------- Class reminder editor ----------
let state; // { data, template: { subject, blocks }, previewAs, lastField }
let dragging = null; // { add: type } from the palette or { move: id } from a block's handle
let previewTimer, previewRevision = 0;

export async function emailEditor() {
  const data = await api("emails/" + KEY);
  state = { data, template: structuredClone(data.template), previewAs: state?.previewAs || "student", lastField: null };
  root.innerHTML = `<div class="crumb"><a href="#/emails">Emails</a>${ms("chevron_right")}<span>Class reminder</span></div>
    <div class="sec-h title-row email-title"><h1>Class reminder</h1><div class="email-actions">
      ${iconButton("restart_alt", "Reset to default", { action: "email-reset", small: false })}
      ${iconButton("send", "Send test", { action: "email-test", text: "Send test", small: false })}
      ${iconButton("save", "Save", { action: "email-save", text: "Save", primary: true, small: false })}
    </div></div>
    <div class="email-edit" id="email-edit">
      <section class="email-main form" aria-label="Email">
        <label>Subject<input name="subject" maxlength="150" data-var-target value="${esc(state.template.subject)}"></label>
        <h2 class="email-h">Insert</h2>
        <div class="email-chips">${data.variables.map((v) =>
          `<button type="button" class="chip var-chip" data-track="email.insert_variable" data-var="${esc(v.name)}" title="{{${esc(v.name)}}}">${esc(v.label)}</button>`).join("")}</div>
        <p class="hint-text">Each {{…}} is filled in for every class.</p>
        <h2 class="email-h">Add</h2>
        <div class="email-chips">${Object.entries(BLOCKS).map(([type, b]) =>
          `<button type="button" class="chip block-chip" draggable="true" data-track="email.add_block" data-add="${type}">${ms(b.icon)}${esc(b.name)}</button>`).join("")}</div>
        <ol class="email-canvas" aria-label="Email blocks"></ol>
      </section>
      <div class="email-side"><div class="email-preview-track">
      <section class="box email-preview" aria-labelledby="email-preview-h">
        <div class="email-preview-h"><h2 id="email-preview-h">Preview</h2>
          <div class="seg" role="group" aria-label="Preview as">
            <button type="button" data-track="email.preview_as" data-as="student" aria-pressed="${state.previewAs === "student"}">Student</button>
            <button type="button" data-track="email.preview_as" data-as="parent" aria-pressed="${state.previewAs === "parent"}">Parent</button>
          </div></div>
        <p class="email-subject" data-preview-subject></p>
        <iframe sandbox title="Email preview" data-preview-frame></iframe>
        <p class="email-error" role="alert" data-preview-error hidden>${ms("error")}<span data-preview-error-text></span></p>
      </section></div>
      <section class="box email-sending form" aria-labelledby="email-sending-h">${sendingPanel(data)}</section>
      </div>
    </div>`;
  const edit = root.querySelector("#email-edit");
  renderCanvas();
  bindEditor(edit);
  refreshPreview(0);
  // Desktop: the whole right column stays in view when it fits the window, otherwise only the preview does.
  const side = edit.querySelector(".email-side");
  const panels = side.querySelectorAll(".email-preview, .email-sending");
  fitSide = () => side.classList.toggle("fits", [...panels].reduce((h, el) => h + el.offsetHeight, 24) <= innerHeight - 32);
  const watch = new ResizeObserver(fitSide);
  for (const el of panels) watch.observe(el);
}
let fitSide = () => {};
addEventListener("resize", () => fitSide());

function sendingPanel(data) {
  const { rule, students, slots, upcoming } = data;
  const slotLabel = (s) => (s.weekly ? `${weekday(s.from)}s ${clock(s.time)}` : `${shortDate(s.from)} ${clock(s.time)}`) +
    (s.subject ? ` · ${subjectOf(s.subject).label}` : "");
  const groups = students.map((s) => {
    const off = rule.skipStudents.includes(s.id);
    const noEmail = `<span data-no-email ${unreachable(s, rule) ? "" : "hidden"}>${meta("mail_off", "No email", "No email for the student or a parent")}</span>`;
    const mine = slots.filter((slot) => slot.student === s.id);
    return `<div class="email-class-group"><div class="email-student"><label class="check"><input type="checkbox" data-skip-student="${esc(s.id)}" data-has-email="${s.hasEmail}" data-parents="${s.parents}" ${off ? "" : "checked"}>${esc(s.name)}</label>${noEmail}</div>
      ${mine.length ? `<ul>${mine.map((slot) => `<li><label class="check"><input type="checkbox" data-skip-slot="${esc(slot.id)}" ${rule.skipSlots.includes(slot.id) ? "" : "checked"} ${off ? "disabled" : ""}>${esc(slotLabel(slot))}</label></li>`).join("")}</ul>` : ""}</div>`;
  }).join("");
  const studentName = (id) => students.find((s) => s.id === id)?.name;
  const next = !rule.enabled ? `<p class="hint-text">Reminders are off.</p>`
    : !upcoming.length ? `<p class="hint-text">No classes in the next 7 days.</p>`
    : `<div class="rows">${upcoming.map((o) => `<div class="row email-next"><div><b>${esc(firstName(studentName(o.student)))} · ${esc(className(o.subject))}</b><small>${esc(`${shortDate(o.date)}, ${clock(o.time)}`)}</small></div>
        <span class="chips">${!o.recipients ? meta("mail_off", "No one to email", "No address for the people this reminder goes to") : o.sent ? meta("check_circle", "Sent") : meta("schedule_send", `Sends ${shortDate(o.sendAt)}, ${clock(o.sendAt.slice(11))}`)}</span></div>`).join("")}</div>`;
  return `<h2 id="email-sending-h">Sending</h2>
    <label class="email-switch"><input type="checkbox" role="switch" id="rule-enabled" ${rule.enabled ? "checked" : ""}><span>Send class reminders</span></label>
    <div class="email-hours"><span aria-hidden="true">Send</span><label><span class="sr">Send this many hours before class</span><input type="number" id="rule-hours" min="1" max="72" step="1" inputmode="numeric" value="${esc(rule.hoursBefore)}"></label><span aria-hidden="true">hours before class</span></div>
    <fieldset class="subject-picks"><legend>Send to</legend>
      <label class="check"><input type="checkbox" id="rule-student" ${rule.toStudent ? "checked" : ""}>Student</label>
      <label class="check"><input type="checkbox" id="rule-parents" ${rule.toParents ? "checked" : ""}>Parents</label></fieldset>
    <fieldset class="email-classes"><legend>Classes</legend>${groups}</fieldset>
    <p class="hint-text">New students and classes are included automatically.</p>
    <h3 class="email-h">Next reminders</h3>${next}`;
}

// Nobody this reminder goes to has an address, under the current Send to ticks.
const unreachable = (s, rule) => !((rule.toStudent && s.hasEmail) || (rule.toParents && s.parents > 0));

function blockCard(b, i, count) {
  const kind = BLOCKS[b.type];
  const field = (name, label, value, attrs = "") =>
    `<label>${label}<input data-field="${name}" data-var-target value="${esc(value)}" ${attrs}></label>`;
  const body = b.type === "heading"
    ? `<input data-field="text" data-var-target aria-label="Heading" maxlength="150" value="${esc(b.text)}">`
    : b.type === "text" ? `<textarea data-field="text" data-var-target aria-label="Text" maxlength="2000" rows="3">${esc(b.text)}</textarea>`
    : b.type === "button" ? `<div class="grid2">${field("label", "Label", b.label, 'maxlength="60"')}${field("url", "Link", b.url, 'maxlength="500"')}</div>`
    : b.type === "details" ? `<dl class="block-details">${[["When", "{{class_date}}, {{class_time}}"], ["Length", "{{class_duration}}"], ["Subject", "{{class_subject}}"], ["Tutor", "{{teacher_name}}"]]
      .map(([dt, dd]) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`).join("")}</dl>`
    : `<hr class="block-rule">`;
  return `<li class="block-card" tabindex="-1" aria-label="${esc(kind.name)}" data-id="${esc(b.id)}" data-type="${b.type}">
    <div class="block-h"><span class="block-handle" draggable="true" aria-hidden="true" title="Drag to reorder">${ms("drag_indicator")}</span>${ms(kind.icon)}<b>${esc(kind.name)}</b>
      <span class="block-tools">${iconButton("arrow_upward", "Move up", { track: "email.block_up", attrs: `data-op="up" ${i === 0 ? "disabled" : ""}` })}${iconButton("arrow_downward", "Move down", { track: "email.block_down", attrs: `data-op="down" ${i === count - 1 ? "disabled" : ""}` })}${iconButton("delete", "Remove", { track: "email.block_remove", attrs: 'data-op="remove"' })}</span></div>
    ${body}</li>`;
}

function renderCanvas(focus) {
  const canvas = root.querySelector(".email-canvas");
  const { blocks } = state.template;
  canvas.innerHTML = blocks.length ? blocks.map((b, i) => blockCard(b, i, blocks.length)).join("")
    : `<li class="email-empty">Add a block to start.</li>`;
  for (const ta of canvas.querySelectorAll("textarea")) grow(ta);
  if (focus) canvas.querySelector(`[data-id="${CSS.escape(focus.id)}"] ${focus.selector}`)?.focus();
}
const grow = (ta) => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 2 + "px"; };

function changed() {
  root.querySelector("#email-edit").dataset.dirty = "true";
  refreshPreview();
}
const newBlock = (type) => ({ id: crypto.randomUUID().slice(0, 8), type,
  ...(type === "heading" || type === "text" ? { text: "" } : type === "button" ? { label: "", url: "{{class_link}}" } : {}) });
function insertBlock(type, index = state.template.blocks.length) {
  const b = newBlock(type);
  state.template.blocks.splice(index, 0, b);
  renderCanvas();
  // The new block comes into view with its first field focused (the card itself for details and divider).
  const card = root.querySelector(`.email-canvas [data-id="${CSS.escape(b.id)}"]`);
  card.scrollIntoView({ block: "nearest" });
  (card.querySelector("input, textarea") || card).focus({ preventScroll: true });
  changed();
}
function moveBlock(id, to) {
  const blocks = state.template.blocks;
  const from = blocks.findIndex((b) => b.id === id);
  if (from < 0) return;
  const [b] = blocks.splice(from, 1);
  blocks.splice(to > from ? to - 1 : to, 0, b);
  changed();
}

function clearDrop(canvas) {
  canvas.classList.remove("drop-into");
  for (const el of canvas.querySelectorAll(".drop-before, .drop-after")) el.classList.remove("drop-before", "drop-after");
}
function dropIndex(canvas, y) {
  const cards = [...canvas.querySelectorAll(".block-card")];
  const i = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
  return { cards, index: i < 0 ? cards.length : i };
}

function bindEditor(edit) {
  const canvas = edit.querySelector(".email-canvas");
  // The last focused text field receives inserted variables (the subject until another field is focused).
  edit.addEventListener("focusin", (e) => { if (e.target.matches("[data-var-target]")) state.lastField = e.target; });
  // Inserting must not take focus away from the field, so its cursor position is kept.
  edit.addEventListener("mousedown", (e) => { if (e.target.closest(".var-chip")) e.preventDefault(); });
  edit.addEventListener("input", (e) => {
    const el = e.target;
    if (el.name === "subject") { state.template.subject = el.value; return changed(); }
    const card = el.closest(".block-card");
    if (card && el.dataset.field) {
      el.removeAttribute("aria-invalid");
      state.template.blocks.find((b) => b.id === card.dataset.id)[el.dataset.field] = el.value;
      if (el.tagName === "TEXTAREA") grow(el);
      return changed();
    }
    if (el.id === "rule-hours" || el.dataset.field === "url") el.removeAttribute("aria-invalid");
    if (el.closest(".email-sending")) edit.dataset.dirty = "true";
  });
  edit.addEventListener("change", (e) => {
    if (e.target.id === "rule-student" || e.target.id === "rule-parents") {
      const rule = { toStudent: edit.querySelector("#rule-student").checked, toParents: edit.querySelector("#rule-parents").checked };
      for (const box of edit.querySelectorAll("[data-skip-student]"))
        box.closest(".email-student").querySelector("[data-no-email]").hidden =
          !unreachable({ hasEmail: box.dataset.hasEmail === "true", parents: Number(box.dataset.parents) }, rule);
    }
    const student = e.target.dataset.skipStudent;
    if (student) for (const box of edit.querySelectorAll(`.email-class-group:has([data-skip-student="${CSS.escape(student)}"]) [data-skip-slot]`))
      box.disabled = !e.target.checked;
    if (e.target.closest(".email-sending")) edit.dataset.dirty = "true";
  });
  edit.addEventListener("click", (e) => {
    const chip = e.target.closest(".var-chip");
    if (chip) {
      const field = state.lastField?.isConnected ? state.lastField : edit.querySelector("[name=subject]");
      const tag = `{{${chip.dataset.var}}}`;
      field.focus();
      field.setRangeText(tag, field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, "end");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const add = e.target.closest("[data-add]");
    if (add) return insertBlock(add.dataset.add);
    const as = e.target.closest("[data-as]");
    if (as) {
      state.previewAs = as.dataset.as;
      for (const b of edit.querySelectorAll("[data-as]")) b.setAttribute("aria-pressed", String(b === as));
      return refreshPreview(0);
    }
    const op = e.target.closest("[data-op]");
    if (!op) return;
    const id = op.closest(".block-card").dataset.id;
    const i = state.template.blocks.findIndex((b) => b.id === id);
    if (op.dataset.op === "remove") {
      state.template.blocks.splice(i, 1);
      const next = state.template.blocks[Math.min(i, state.template.blocks.length - 1)];
      renderCanvas(next && { id: next.id, selector: '[data-op="remove"]' });
      if (!next) edit.querySelector(".block-chip")?.focus();
      return changed();
    }
    const dir = op.dataset.op;
    moveBlock(id, dir === "up" ? i - 1 : i + 2);
    renderCanvas();
    // Keep focus on the moved block: the same button, or the other one once it reaches the end.
    const card = canvas.querySelector(`[data-id="${CSS.escape(id)}"]`);
    const same = card.querySelector(`[data-op="${dir}"]`);
    (same.disabled ? card.querySelector(`[data-op="${dir === "up" ? "down" : "up"}"]`) : same).focus();
  });
  // Drag a palette chip onto the canvas to insert it, or a block's handle to reorder. A line shows where it lands.
  edit.addEventListener("dragstart", (e) => {
    const add = e.target.closest?.("[data-add]");
    const handle = e.target.closest?.(".block-handle");
    if (!add && !handle) return;
    dragging = add ? { add: add.dataset.add } : { move: handle.closest(".block-card").dataset.id };
    e.dataTransfer.effectAllowed = add ? "copy" : "move";
    e.dataTransfer.setData("text/plain", add ? add.dataset.add : "");
    if (handle) e.dataTransfer.setDragImage(handle.closest(".block-card"), 16, 16);
  });
  edit.addEventListener("dragend", () => { dragging = null; clearDrop(canvas); });
  canvas.addEventListener("dragover", (e) => {
    if (!dragging) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragging.add ? "copy" : "move";
    clearDrop(canvas);
    const { cards, index } = dropIndex(canvas, e.clientY);
    if (!cards.length) canvas.classList.add("drop-into");
    else if (index < cards.length) cards[index].classList.add("drop-before");
    else cards.at(-1).classList.add("drop-after");
  });
  canvas.addEventListener("dragleave", (e) => { if (!canvas.contains(e.relatedTarget)) clearDrop(canvas); });
  canvas.addEventListener("drop", (e) => {
    if (!dragging) return;
    e.preventDefault();
    const { index } = dropIndex(canvas, e.clientY);
    clearDrop(canvas);
    const drag = dragging;
    dragging = null;
    if (drag.add) insertBlock(drag.add, index);
    else { moveBlock(drag.move, index); renderCanvas(); }
  });
}

// The server renders the preview (the same code as the real email). A validation error shows in its place.
function refreshPreview(delay = 400) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    const mine = ++previewRevision;
    const panel = root.querySelector(".email-preview");
    if (!panel) return;
    const frame = panel.querySelector("[data-preview-frame]"), error = panel.querySelector("[data-preview-error]");
    const subject = panel.querySelector("[data-preview-subject]");
    try {
      const mail = await api(`emails/${KEY}/preview`, { ...state.template, as: state.previewAs });
      if (mine !== previewRevision) return;
      subject.textContent = mail.subject;
      // A new iframe each time: a sandboxed iframe that was hidden (display: none) stays blank when shown again.
      const fresh = frame.cloneNode(false);
      fresh.hidden = false;
      fresh.srcdoc = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#ffffff">${mail.html}</body>`;
      frame.replaceWith(fresh);
      subject.hidden = false;
      error.hidden = true;
    } catch (e) {
      if (mine !== previewRevision) return;
      error.querySelector("[data-preview-error-text]").textContent = e.message;
      frame.hidden = subject.hidden = true;
      error.hidden = false;
    }
  }, delay);
}

function readRuleForm() {
  const edit = root.querySelector("#email-edit");
  const box = (id) => edit.querySelector("#" + id).checked;
  return {
    enabled: box("rule-enabled"), hoursBefore: edit.querySelector("#rule-hours").value, toStudent: box("rule-student"), toParents: box("rule-parents"),
    skipStudents: [...edit.querySelectorAll("[data-skip-student]:not(:checked)")].map((el) => el.dataset.skipStudent),
    skipSlots: [...edit.querySelectorAll("[data-skip-slot]:not(:checked)")].map((el) => el.dataset.skipSlot),
  };
}

// The same rule as the server (email-template.mjs readTemplate), to find the Link field a refused save is about.
const validLink = (url) => /^\{\{\s*class_link\s*\}\}$/.test(url) || (/^https:\/\/\S+$/.test(url) && !url.includes("{{") && URL.canParse(url));

/** The editor's header actions (app.js runs them one at a time and shows any error). */
export async function emailAction(action) {
  if (action === "email-save") {
    const edit = root.querySelector("#email-edit");
    const rule = readRuleForm();
    const hours = edit.querySelector("#rule-hours");
    const badHours = () => { hours.setAttribute("aria-invalid", "true"); hours.focus(); return Error("Use 1–72 hours."); };
    // Digits only, 1–72: "1e1" or "2.5" never reach the server.
    if (!/^\d+$/.test(rule.hoursBefore) || +rule.hoursBefore < 1 || +rule.hoursBefore > 72) throw badHours();
    try {
      await api(`emails/${KEY}`, { ...state.template, rule });
    } catch (error) {
      if (error.message === "Use 1–72 hours.") badHours();
      if (error.message === "Use an https link or {{class_link}}.") {
        const link = [...edit.querySelectorAll('[data-field="url"]')].find((el) => !validLink(el.value.trim()));
        link?.setAttribute("aria-invalid", "true");
        link?.focus();
      }
      throw error;
    }
    root.querySelector("#email-edit")?.removeAttribute("data-dirty");
    await emailEditor();
    return message("Email saved.");
  }
  if (action === "email-test") {
    const { email } = await api(`emails/${KEY}/test`, state.template);
    return message(`Test sent to ${email}.`);
  }
  if (action === "email-reset") {
    if (!window.confirm("Replace this email with the default? Your sending settings stay.")) return;
    state.template = structuredClone(state.data.defaults);
    root.querySelector("#email-edit [name=subject]").value = state.template.subject;
    renderCanvas();
    changed();
  }
}
