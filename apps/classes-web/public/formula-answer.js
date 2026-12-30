import { MathfieldElement } from "./math-input/mathlive.mjs";
import { renderFormula } from "./markdown.js";

MathfieldElement.fontsDirectory = "/math-input/fonts";
MathfieldElement.soundsDirectory = null;

// Each template has a short visual label, a spoken name, and (when different) an insertion.
const palette = {
  Basic: [
    ["Fraction", "\\dfrac{a}{b}", "\\frac{#@}{#?}"], ["Square root", "\\sqrt{x}", "\\sqrt{#0}"],
    ["Power", "x^n", "#@^{#?}"], ["Subscript", "x_n", "#@_{#?}"],
    ["Scientific notation", "\\times 10^n", "\\times 10^{#?}"], ["Pi", "\\pi"],
    ["Plus or minus", "\\pm"], ["Right arrow", "\\to"],
    ["Absolute value", "|x|", "\\left|#0\\right|"], ["Nth root", "\\sqrt[n]{x}", "\\sqrt[#?]{#?}"],
    ["Multiply", "\\times"], ["Approximately equal", "\\approx"],
    ["Mixed number", "2\\tfrac{1}{3}", "#?\\,\\frac{#?}{#?}"], ["Percent", "\\%"],
    ["Less than or equal", "\\le"], ["Greater than or equal", "\\ge"],
  ],
  Functions: [
    ...["sin", "cos", "tan", "arcsin", "arccos", "arctan", "ln", "log"].map(fn => [fn, "\\" + fn, "\\" + fn + "\\left(#0\\right)"]),
    ["Log with base", "\\log_b x", "\\log_{#?}\\left(#?\\right)"], ["Exponential", "e^x", "e^{#?}"],
    ["Piecewise function", "\\{\\,f(x)", "\\begin{cases}#? & #? \\\\ #? & #?\\end{cases}"],
    ["Composition", "f\\circ g", "\\circ"],
  ],
  Calculus: [
    ["Derivative", "\\dfrac{dy}{dx}", "\\frac{\\mathrm{d}#?}{\\mathrm{d}#?}"],
    ["Second derivative", "\\dfrac{d^2y}{dx^2}", "\\frac{\\mathrm{d}^2#?}{\\mathrm{d}#?^2}"],
    ["Partial derivative", "\\dfrac{\\partial f}{\\partial x}", "\\frac{\\partial #?}{\\partial #?}"],
    ["Limit", "\\lim\\limits_{x\\to a}", "\\lim_{#?\\to #?}#?"],
    ["Integral", "\\int", "\\int #?\\,\\mathrm{d}#?"],
    ["Definite integral", "\\int_a^b", "\\int_{#?}^{#?}#?\\,\\mathrm{d}#?"],
    ["Double integral", "\\iint", "\\iint #?\\,\\mathrm{d}#?\\,\\mathrm{d}#?"],
    ["Sum", "\\sum", "\\sum_{#?}^{#?}#?"],
    ["Product", "\\prod", "\\prod_{#?}^{#?}#?"],
    ["Infinity", "\\infty"], ["Gradient", "\\nabla"], ["Prime", "f'", "#@^{\\prime}"],
  ],
  "Algebra & Stats": [
    ["Matrix", "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}"], ["Vector", "\\overrightarrow{v}", "\\overrightarrow{#@}"],
    ["Mean", "\\bar{x}", "\\overline{#@}"], ["Estimate", "\\hat{p}", "\\hat{#@}"],
    ["Conditional probability", "P(A\\mid B)", "P\\left(#?\\mid #?\\right)"],
    ["Combination", "\\binom{n}{r}", "\\binom{#?}{#?}"], ["Normal distribution", "N(\\mu,\\sigma^2)", "N\\left(#?,#?\\right)"],
    ["Confidence interval", "[a,b]", "\\left[#?,#?\\right]"], ["Real numbers", "\\mathbb{R}"],
    ["Imaginary unit", "\\mathrm{i}"], ["Dot product", "\\cdot"], ["System of equations", "\\{\\,x,y", "\\begin{cases}#?=#?\\\\ #?=#?\\end{cases}"],
    ["Element of", "\\in"], ["Not an element", "\\notin"], ["Union", "\\cup"], ["Intersection", "\\cap"],
    ["For all", "\\forall"], ["There exists", "\\exists"], ["And", "\\land"], ["Or", "\\lor"],
    ["Implies", "\\Rightarrow"], ["If and only if", "\\iff"], ["Exclusive or", "\\oplus"], ["Factorial", "!"],
  ],
  Science: [
    ["Scientific notation", "\\times 10^n", "\\times 10^{#?}"], ["Plus or minus", "\\pm"],
    ["Delta", "\\Delta"], ["Theta", "\\theta"], ["Lambda", "\\lambda"], ["Sigma", "\\sigma"],
    ["Mu", "\\mu"], ["Omega", "\\omega"], ["Ohm", "\\Omega"], ["Degree", "{}^\\circ", "^{\\circ}"],
    ["Degrees Celsius", "{}^\\circ\\mathrm{C}", "^{\\circ}\\mathrm{C}"], ["Unit", "\\mathrm{unit}"],
    ...["m/s", "m/s^2", "kg", "N", "J", "W", "V", "A", "Hz", "Pa", "mol/L", "kJ/mol"].map(unit => [unit, "\\mathrm{" + unit + "}", "\\,\\mathrm{" + unit + "}"]),
  ],
  Chemistry: [
    ["Plus", "+", " + "], ["Reaction", "\\to", " -> "], ["Equilibrium", "\\rightleftharpoons", " <=> "],
    ["Isotope", "{}^{14}_{6}\\mathrm{C}"],
    ...["s", "l", "g", "aq"].map((state, i) => [["Solid", "Liquid", "Gas", "Aqueous"][i], "\\mathrm{(" + state + ")}", "(" + state + ")"]),
    ...["+", "-", "2+", "2-", "3+", "3-"].map(charge => ["Charge " + charge, "{}^{" + charge + "}", "^" + charge]),
    ["Hydrate", "\\cdot", " * "], ["Electron", "\\mathrm{e}^-", "e-"],
  ],
};

const aliases = { differentialD: "\\mathrm{d}", exponentialE: "\\mathrm{e}", imaginaryI: "\\mathrm{i}", doubleprime: "\\prime\\prime" };
export const formulaLatex = field => field.value.trim().replace(/\\(differentialD|exponentialE|imaginaryI|doubleprime)\b/g, (_, key) => aliases[key]);

function configure(field) {
  field.smartSuperscript = false;
  // MathLive lacks KaTeX's array rule. Keep the original command on export.
  field.macros = { ...field.macros, hline: { def: "\\,", expand: false }, dots: { def: "\\ldots", expand: false } };
  const shortcuts = { ...field.inlineShortcuts };
  // Let / take the entire numerator dy. MathLive's differentialD shortcut splits it.
  for (const key of ["dx", "dy", "dt"]) delete shortcuts[key];
  field.inlineShortcuts = { ...shortcuts, log: "\\log", notin: "\\notin", xor: "\\oplus", xbar: "\\bar{x}",
    phat: "\\hat{p}", partial: "\\partial", "∂": "\\partial", "∆": "\\Delta" };
  // Leave a completed script or quick fraction before the next operation.
  // Parenthesised expressions stay grouped while the user types inside them.
  function leaveGroup(openParen = false) {
    const next = field.getElementInfo(field.position + 1);
    const here = field.getElementInfo(field.position);
    if (!next || !here?.latex || here.depth <= next.depth) return;
    if (/^(?:\\(?:log|ln|sin|cos|tan))?[\^_]/.test(next.latex) || (!openParen && /^\\[dt]?frac/.test(next.latex)))
      field.executeCommand("moveAfterParent");
  }
  field.addEventListener("keydown", event => {
    if (!field.selectionIsCollapsed || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    // Move before MathLive starts constructing a matched pair of parentheses.
    if (event.key === "(") leaveGroup(true);
    if (event.key === "|" && /P\\left\([^()]*\\right\)$/.test(field.value) && field.getElementInfo(field.position + 1)?.latex?.startsWith("\\left(")) {
      event.preventDefault();
      event.stopPropagation();
      field.insert("\\mid");
    }
  }, true);
  // MathLive sends beforeinput for both the physical keyboard and its on-screen keypad.
  field.addEventListener("beforeinput", event => {
    if (field.selectionIsCollapsed && !event.isComposing &&
        ["+", "-", "=", "<", ">", "*", "/", "\\times", "\\cdot", "\\frac{#@}{#?}"].includes(event.data)) leaveGroup();
  });
}

const toSuperscript = value => value.replace(/[0-9+-]/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻"["0123456789+-".indexOf(c)]);
const chargeSyntax = text => text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]/g, s =>
  "^" + [...s].map(c => "0123456789+-"["⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻".indexOf(c)]).join("")).replace(/[₀-₉]/g, c => String(c.charCodeAt(0) - 8320));

// Common classroom ions. Keep stoichiometric counts such as NH4+ and NO3- intact.
function ionCharges(text) {
  return text.replace(/(^|\s)([0-9]*)(Ca|Mg|Fe|Cu|Zn|Al|Ba|Mn|Pb|Sn|Cr|Ni|Co|Sr|Cd|Ag|Hg|Ti|V|SO4|SO3|CO3|PO4|CrO4|Cr2O7|C2O4|HPO4|\[[^\]]+\])([2-6])([+-])(?=$|\s|\(aq\))/g,
    "$1$2$3^$4$5");
}

export function editFormula(initial, apply, subject, showTable = false) {
  const chemical = /^\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}$/.exec(initial);
  const dialog = document.createElement("dialog");
  dialog.className = "formula-dialog";
  dialog.setAttribute("aria-labelledby", "formula-title");
  dialog.innerHTML = `<div class="formula-body">
    <div class="formula-head"><h2 id="formula-title">${initial ? "Edit" : "Insert"} formula</h2>
      <button type="button" class="formula-close" aria-label="Cancel" data-track="formula.cancel">×</button></div>
    <div class="formula-modes" role="group" aria-label="Formula tools"></div>
    <div class="formula-keys" role="group" aria-label="Common symbols"></div>
    <div class="formula-extra" hidden></div>
    <math-field aria-label="Maths formula"></math-field>
    <div class="formula-chem"><input aria-label="Chemical formula" placeholder="2H2 + O2 -> 2H2O" spellcheck="false" autocomplete="off" autocapitalize="off">
      <button type="button" class="btn sm ghost" data-track="formula.periodic" aria-expanded="false">Periodic table</button>
      <div class="formula-elements" hidden></div>
      <div class="formula-result" aria-live="polite"></div>
      <label class="check" hidden><input type="checkbox" checked>Use the suggested ion charge</label>
    </div>
    <p class="formula-help"></p>
    <div class="row-actions">
      ${initial ? '<button type="button" class="btn ghost" data-track="formula.remove">Remove</button>' : ""}
      <button type="button" class="btn ghost" data-track="formula.next">Next box</button>
      <button type="button" class="btn" data-track="formula.apply">${initial ? "Update" : "Insert"}</button>
    </div>
  </div><div class="formula-keyboard"></div>`;
  document.body.append(dialog);
  const field = dialog.querySelector("math-field");
  configure(field);
  const chem = dialog.querySelector(".formula-chem input");
  const result = dialog.querySelector(".formula-result");
  const suggest = dialog.querySelector(".formula-chem label");
  const extra = dialog.querySelector(".formula-extra");
  const keys = dialog.querySelector(".formula-keys");
  const hint = dialog.querySelector(".formula-help");
  const modes = dialog.querySelector(".formula-modes");
  const next = dialog.querySelector('[data-track="formula.next"]');
  const applyButton = dialog.querySelector('[data-track="formula.apply"]');
  const keyboard = window.mathVirtualKeyboard;
  const previousContainer = keyboard.container;
  const keyboardBox = dialog.querySelector(".formula-keyboard");
  keyboard.container = keyboardBox;
  const resize = () => { keyboardBox.style.height = keyboard.boundingRect.height + "px"; };
  keyboard.addEventListener("geometrychange", resize);
  if (chemical) chem.value = chemical[1].replace(/\^([0-9]*[+-])/g, (_, charge) => toSuperscript(charge));
  else field.value = initial;
  const original = field.value;
  const originalChem = chem.value;
  if (chemical && ionCharges(chemical[1]) !== chemical[1]) suggest.firstElementChild.checked = false;
  function value() {
    if (!field.hidden) return !chemical && field.value === original ? initial : formulaLatex(field);
    const raw = chargeSyntax(chem.value.trim());
    const suggested = ionCharges(raw);
    suggest.hidden = raw === suggested;
    if (chemical && chem.value === originalChem && (suggest.hidden || !suggest.firstElementChild.checked)) return initial;
    return raw ? "\\ce{" + (suggest.firstElementChild.checked ? suggested : raw) + "}" : "";
  }
  function preview() {
    const latex = value();
    const incomplete = latex.includes("\\placeholder");
    applyButton.disabled = !latex || incomplete || !extra.hidden;
    next.hidden = field.hidden || !extra.hidden;
    next.textContent = incomplete ? "Next box" : "Exit group →";
    hint.textContent = field.hidden ? "Type H2O or Ca2+. Use a charge key for ions."
      : incomplete ? "Fill the highlighted box. Use Tab or Next box to continue."
      : "Type / for a fraction or sqrt for a root. Use → to leave a group.";
    result.replaceChildren();
    if (!extra.hidden) hint.textContent = "Choose Add to insert into the formula.";
    if (!latex || incomplete) return;
    try {
      renderFormula(latex, result, { strict: "ignore" });
    } catch {
      hint.textContent = "Check the formula before inserting it.";
      applyButton.disabled = true;
    }
  }
  const insert = text => {
    extra.hidden = true;
    if (field.hidden) {
      chem.setRangeText(text, chem.selectionStart, chem.selectionEnd, "end");
      chem.focus();
    } else {
      field.focus();
      field.insert(text);
      // MathLive can report focus while the now-hidden unit or matrix button still owns it.
      if (document.activeElement !== field) HTMLElement.prototype.focus.call(field);
    }
    preview();
  };
  function unitInput() {
    extra.hidden = false;
    extra.innerHTML = '<label>Unit<input type="text" placeholder="e.g. kg m/s^2" maxlength="40" required></label><button type="button" class="btn sm" data-track="formula.unit">Add</button>';
    const input = extra.querySelector("input");
    extra.querySelector("button").onclick = () => {
      const unit = input.value.trim();
      input.setCustomValidity(/^[a-zA-ZµμΩ°0-9 .·/()^-]+$/.test(unit) && !/\^(?!-?\d)/.test(unit) ? "" : "Use a unit such as kg m/s^2.");
      if (input.reportValidity()) insert("\\,\\mathrm{" + unit.replace(/\^(-?\d+)/g, "^{$1}").replaceAll(" ", "\\,").replace(/[µμ]/g, "\\mu ").replaceAll("Ω", "\\Omega ").replaceAll("°", "{}^\\circ ") + "}");
    };
    keyboard.hide();
    input.focus();
    preview();
  }
  function dimensions(isotope) {
    extra.hidden = false;
    extra.innerHTML = (isotope
      ? '<label>Element<input name="element" value="C" maxlength="2" pattern="[A-Z][a-z]?"></label><label>Mass<input name="mass" type="number" min="1" max="999" value="14"></label><label>Atomic no.<input name="number" type="number" min="1" max="118" value="6"></label>'
      : '<label>Rows<input type="number" min="1" max="6" value="2"></label><label>Columns<input type="number" min="1" max="6" value="2"></label><label>Style<select><option value="pmatrix">( )</option><option value="bmatrix">[ ]</option><option value="vmatrix">| |</option></select></label>') +
      '<button type="button" class="btn sm" data-track="formula.create">Add</button>';
    const fields = [...extra.querySelectorAll("input,select")];
    fields.forEach(f => f.required = true);
    extra.querySelector("button").onclick = () => {
      if (fields.some(f => !f.reportValidity())) return;
      const [a, b, c] = fields.map(f => f.value);
      if (isotope) return insert("^{"+b+"}_{"+c+"}"+a);
      const row = Array(Number(b)).fill("#?").join(" & ");
      insert("\\begin{" + c + "}" + Array(Number(a)).fill(row).join("\\\\") + "\\end{" + c + "}");
    };
    keyboard.hide();
    fields[0].focus();
    preview();
  }
  const periodic = dialog.querySelector('[data-track="formula.periodic"]');
  const elements = dialog.querySelector(".formula-elements");
  periodic.onclick = async () => {
    if (!elements.hasChildNodes()) {
      const { tableMarkup, activateTable } = await import("./periodic-table.js");
      elements.innerHTML = tableMarkup(true);
      activateTable(elements, { label: "Insert", target: chem, insert });
    }
    elements.hidden = !elements.hidden;
    keys.hidden = !elements.hidden;
    periodic.setAttribute("aria-expanded", String(!elements.hidden));
    periodic.textContent = elements.hidden ? "Periodic table" : "Hide periodic table";
    chem.placeholder = elements.hidden ? "2H2 + O2 -> 2H2O" : "Drag elements here or type a formula";
    if (!elements.hidden) chem.scrollIntoView({ block: "nearest" });
  };
  function mode(group) {
    extra.hidden = true;
    field.hidden = group === "Chemistry";
    chem.parentElement.hidden = !field.hidden;
    keys.hidden = field.hidden && !elements.hidden;
    for (const tab of modes.children) tab.setAttribute("aria-pressed", String(tab.textContent === group));
    keys.replaceChildren();
    keys.scrollTop = 0;
    for (const [name, label, text = label] of palette[group]) {
      const button = document.createElement("button");
      button.dataset.track = "formula.symbol";
      button.type = "button";
      button.title = name;
      button.setAttribute("aria-label", name);
      renderFormula(label, button);
      button.onmousedown = e => e.preventDefault();
      button.onclick = () => {
        if (name === "Unit") return unitInput();
        if (name === "Matrix" || name === "Isotope") return dimensions(name === "Isotope");
        insert(name.startsWith("Charge ") ? toSuperscript(text.slice(1)) : text);
      };
      keys.append(button);
    }
    preview();
    if (field.hidden) keyboard.hide();
    (field.hidden ? chem : field).focus();
  }
  for (const group of Object.keys(palette)) {
    const button = document.createElement("button");
    button.dataset.track = group === "Chemistry" ? "formula.chemistry" : group === "Basic" ? "formula.maths" : "formula.tools";
    button.type = "button";
    button.textContent = group;
    button.onclick = () => mode(group);
    modes.append(button);
  }
  next.onclick = () => {
    field.focus();
    field.executeCommand(field.value.includes("\\placeholder") ? "moveToNextPlaceholder" : "moveAfterParent");
  };
  dialog.oninput = preview;
  dialog.onclose = () => {
    keyboard.removeEventListener("geometrychange", resize);
    keyboard.hide();
    keyboard.container = previousContainer;
    dialog.remove();
  };
  dialog.querySelector('[data-track="formula.cancel"]').onclick = () => dialog.close();
  const commit = latex => { dialog.close(); apply(latex); };
  const remove = dialog.querySelector('[data-track="formula.remove"]');
  if (remove) remove.onclick = () => commit("");
  applyButton.onclick = () => commit(value());
  dialog.showModal();
  const start = { chemistry: "Chemistry", physics: "Science", biology: "Science" }[subject] || "Basic";
  mode(chemical || showTable ? "Chemistry" : initial ? "Basic" : start);
  if (showTable) periodic.click();
}

export function enableFormulaInput(panel) {
  const field = panel.querySelector("math-field");
  configure(field);
  panel.querySelector("[data-tools]").onclick = () => editFormula(formulaLatex(field), value => {
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }, panel.closest("[data-subject]")?.dataset.subject);
  const canvas = panel.querySelector("canvas");
  const clear = panel.querySelector("[data-clear-formula]");
  const convert = panel.querySelector("[data-convert-formula]");
  const status = panel.querySelector("[role=status]");
  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 3;
  ctx.lineCap = ctx.lineJoin = "round";
  const strokes = [];
  let pointer = null;
  function point(e) {
    const box = canvas.getBoundingClientRect();
    return { x: (e.clientX - box.left) * canvas.width / box.width, y: (e.clientY - box.top) * canvas.height / box.height };
  }
  canvas.onpointerdown = e => {
    if (pointer !== null || convert.dataset.busy) return;
    e.preventDefault();
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    const first = point(e);
    strokes.push({ points: [first], lineWidth: ctx.lineWidth });
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(first.x + 0.1, first.y + 0.1);
    ctx.stroke();
    status.textContent = "";
    convert.disabled = false;
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== pointer) return;
    const next = point(e);
    strokes.at(-1).points.push(next);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
  };
  canvas.onlostpointercapture = () => { pointer = null; };
  clear.onclick = () => {
    strokes.length = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    status.textContent = "";
    convert.disabled = true;
  };
  convert.onclick = async () => {
    clear.disabled = convert.disabled = true;
    convert.dataset.busy = "true";
    const previous = field.value;
    status.textContent = "Recognizing handwriting…";
    try {
      const { recognize } = await import("./math-input/recognize.js");
      const latex = await recognize(strokes);
      if (!panel.isConnected) return;
      if (field.value !== previous) {
        status.textContent = "Your answer changed during conversion. Convert again to replace it.";
        return;
      }
      field.value = latex;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      status.textContent = "Check the formula above and edit it if needed.";
      field.focus();
    } catch (error) {
      status.textContent = "Conversion failed. " + error.message;
    } finally {
      clear.disabled = convert.disabled = false;
      delete convert.dataset.busy;
    }
  };
}
