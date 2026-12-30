import { api, esc, hydrateRichText, message, ms, richText, root } from "./ui.js";
import {
  arrange, circuit, dimensions, distance, grid, inks, isLink, isNode, libraries, links, makeItem, miniature,
  nearestSegment, pathPoints, picture, ports, readItems, reference, resolve, scalable, spliceWire,
} from "./diagram-shapes.js";

const tools = [
  ["select", "near_me", "Select and move (V)"], ["pan", "pan_tool", "Pan (H)"],
  ["wire", "polyline", "Wire (W)"], ["line", "horizontal_rule", "Line (L)"], ["arrow", "arrow_right_alt", "Arrow (A)"],
  ["pen", "draw", "Freehand (P)"], ["text", "title", "Text (T)"], ["erase", "ink_eraser", "Eraser (E)"],
];
const button = (cmd, icon, name, text = "") =>
  `<button type="button" data-track="diagram.${cmd}" data-cmd="${cmd}" aria-label="${name}" title="${name}">${ms(icon)}${text && `<span>${text}</span>`}</button>`;
const blank = i => ({ id: crypto.randomUUID(), title: "Diagram " + i, items: [] });

function page(back, question, number) {
  return `<div class="dg" tabindex="-1">
    <header class="dg-head">
      <a href="${esc(back)}" aria-label="Back to question" title="Back to question">${ms("arrow_back")}</a>
      <div class="dg-title"><input aria-label="Diagram name" maxlength="80"><span role="status"></span></div>
      <details class="dg-drafts"><summary data-track="diagram.drafts">${ms("folder_open")}<span>Drafts</span>${ms("expand_more")}</summary>
        <div class="dg-menu"><strong>My drafts · Q${number}</strong><div data-list></div>
          ${button("new", "add", "New draft", "New draft")}
          ${button("copy", "content_copy", "Duplicate draft", "Duplicate draft")}
          ${button("remove", "delete", "Delete draft", "Delete draft")}
        </div>
      </details>
      <button type="button" class="dg-attach" data-track="diagram.attach" data-cmd="attach"></button>
    </header>
    <div class="dg-work">
      <div class="dg-library">
        <div class="dg-prompt"><b>Question ${number}</b>${richText(question.prompt, "dg-question")}</div>
        <div class="dg-groups">${Object.keys(libraries).map(name => `<button type="button" data-track="diagram.library" data-group="${name}">${name}</button>`).join("")}</div>
        ${button("periodic", "grid_on", "Periodic table", "Periodic table")}
        <div class="dg-parts"></div>
        <small>Drag onto the canvas or tap to add</small>
      </div>
      <div class="dg-stage">
        <svg class="dg-paper" aria-label="Diagram canvas" xmlns="http://www.w3.org/2000/svg"><g data-scene></g><g data-handles></g></svg>
        <div class="dg-tools dg-float">
          ${button("library", "widgets", "Show or hide components")}
          ${tools.map(t => button(...t)).join("")}
          ${button("layout", "auto_fix_high", "Auto layout", "Auto layout")}
        </div>
        <div class="dg-inspect dg-float" hidden></div>
        <div class="dg-history dg-float">${button("undo", "undo", "Undo")}${button("redo", "redo", "Redo")}</div>
        <div class="dg-zoom dg-float">${button("minus", "remove", "Zoom out")}<button type="button" data-track="diagram.zoom" data-cmd="reset" aria-label="Reset zoom"></button>${button("plus", "add", "Zoom in")}${button("fit", "fit_screen", "Fit drawing")}</div>
        <div class="dg-hint"></div>
      </div>
    </div>
  </div>`;
}

// The drawing itself stays editable. Only the visible artwork is rasterised, at a scale independent of the viewport.
async function snapshot(scene, items) {
  const box = scene.getBBox();
  const w = box.width + 64, h = box.height + 64;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box.x - 32} ${box.y - 32} ${w} ${h}">${picture(items)}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(3, 4096 / Math.max(w, h));
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw Error("Could not create the diagram image.");
    return new File([blob], "diagram.png", { type: "image/png" });
  } finally { URL.revokeObjectURL(url); }
}

export async function openDiagram(c, [sectionId, questionId]) {
  const homework = sectionId === "homework";
  const questions = homework ? c.questions : c.sections.find(s => s.id === sectionId)?.questions;
  const index = homework ? Number(questionId) : questions?.findIndex(q => q.id === questionId);
  if (!questions?.[index]) throw Error("This question is no longer available.");
  const target = homework ? index : sectionId + "?question=" + encodeURIComponent(questionId);
  const base = "classes/" + c.id + "/";
  const path = base + "diagram/" + target;
  const upload = base + (homework ? "answer/" : "section-answer/") + target + (homework ? "?" : "&") + "name=diagram.png&diagram=";
  const back = homework ? `#/homework/${c.id}/${index + 1}` : `#/lesson/${c.id}`;
  const { drafts, attached } = await api(path);
  root.innerHTML = page(back, questions[index], index + 1);
  await hydrateRichText();
  const board = root.querySelector(".dg");
  const find = selector => board.querySelector(selector);
  const command = name => find(`[data-cmd="${name}"]`);
  const paper = find(".dg-paper"), scene = find("[data-scene]"), handles = find("[data-handles]");
  const inspector = find(".dg-inspect"), menu = find(".dg-drafts"), title = find(".dg-title input");
  const status = find("[role=status]"), hint = find(".dg-hint");
  const narrow = () => matchMedia("(max-width: 760px)").matches;

  let draft, items, selected, drag, hover, magnet, tool = "select", color = inks[0];
  let cx = 0, cy = 0, zoom = 1;
  let undo = [], redo = [];
  let timer, saving, revision = 0, saved = 0;
  const dirty = () => saved !== revision;
  function listDrafts() {
    find("[data-list]").innerHTML = drafts.map(d =>
      `<button type="button" data-track="diagram.open" data-draft="${esc(d.id)}" aria-current="${d.id === draft.id}">${ms(attached.includes(d.id) ? "attach_file" : "draft")}<span>${esc(d.title)}</span></button>`).join("");
    command("remove").disabled = !drafts.some(d => d.id === draft.id);
    command("new").disabled = command("copy").disabled = drafts.length >= 20;
  }
  function changed() {
    revision++;
    status.textContent = "Saving…";
    clearTimeout(timer);
    timer = setTimeout(() => flush().catch(error => message(error.message)), 400);
  }
  async function flush() {
    clearTimeout(timer);
    while (saving) await saving;
    while (dirty()) {
      const version = revision;
      const data = { id: draft.id, title: title.value.trim() || "Untitled diagram",
        items: structuredClone(drag?.before ?? items), view: { cx, cy, zoom } };
      saving = api(path, data);
      try {
        await saving;
        saved = version;
        const old = drafts.findIndex(d => d.id === data.id);
        if (old >= 0) drafts.splice(old, 1);
        drafts.unshift(data);
        listDrafts();
        if (!dirty()) status.textContent = "Draft saved";
      } catch (error) {
        status.textContent = "Not saved";
        throw error;
      } finally { saving = null; }
    }
  }
  title.oninput = changed;
  title.onblur = () => { title.value = title.value.trim() || "Untitled diagram"; };
  function open(d) {
    draft = d;
    window.history.replaceState({ diagram: d.id }, "");
    items = structuredClone(readItems(d.items));
    title.value = d.title;
    status.textContent = drafts.includes(d) ? "Draft saved" : "Private draft";
    const updating = attached.includes(d.id);
    command("attach").innerHTML = ms("attach_file") + (updating ? 'Update<span>answer</span>' : 'Attach<span>to answer</span>');
    command("attach").title = "Only the attached image is shared. Drafts stay private.";
    selected = drag = hover = magnet = null;
    undo = []; redo = [];
    listDrafts();
    choose("select");
    if (d.view) {
      ({ cx, cy, zoom } = d.view);
      viewport(); decorate();
    } else fit();
  }
  function remember(before) {
    if (JSON.stringify(before) === JSON.stringify(items)) return;
    undo.push(before);
    if (undo.length > 60) undo.shift();
    redo = [];
    changed();
  }
  function edit(change) {
    const before = structuredClone(items);
    change();
    remember(before);
    draw();
    inspect();
  }
  function undoOrRedo(from, to) {
    if (!from.length) return;
    to.push(items);
    items = from.pop();
    selected = null;
    changed();
    draw(); inspect();
  }
  function library(name) {
    command("periodic").hidden = name !== "Chemistry";
    for (const b of board.querySelectorAll("[data-group]")) b.setAttribute("aria-pressed", b.dataset.group === name);
    const parts = find(".dg-parts");
    parts.innerHTML = Object.entries(libraries[name]).map(([type, label]) =>
      `<button type="button" data-track="diagram.part" data-part-type="${type}">${miniature(type)}<span>${label}</span></button>`).join("");
    parts.scrollTop = 0;
  }
  function choose(name) {
    tool = name;
    selected = hover = magnet = null;
    for (const [key] of tools) command(key).setAttribute("aria-pressed", key === tool);
    for (const tile of board.querySelectorAll("[data-part-type]"))
      tile.setAttribute("aria-pressed", tile.dataset.partType === tool);
    paper.dataset.tool = name;
    hint.textContent = links.includes(name) ? "Drag between connection points · Esc to finish" :
      ({ select: "Drag a part to move it · Drag a dot to connect", pan: "Drag to pan · Scroll to zoom",
        pen: "Drag to draw", erase: "Tap an object to erase it", text: "Click to place text" })[name];
    draw(); inspect();
  }
  const point = e => {
    const box = paper.getBoundingClientRect();
    return { x: (e.clientX - box.left - box.width / 2) / zoom + cx, y: (e.clientY - box.top - box.height / 2) / zoom + cy };
  };
  function viewport() {
    const { width, height } = paper.getBoundingClientRect();
    paper.setAttribute("viewBox", [cx - width / zoom / 2, cy - height / zoom / 2, width / zoom, height / zoom].join(" "));
    const step = 20 * zoom * (zoom < .5 ? 4 : 1);
    paper.style.backgroundSize = `${step}px ${step}px`;
    paper.style.backgroundPosition = `${width / 2 - cx * zoom - step / 2}px ${height / 2 - cy * zoom - step / 2}px`;
    command("reset").textContent = Math.round(zoom * 100) + "%";
  }
  function magnify(scale, around = { x: cx, y: cy }) {
    const old = zoom;
    zoom = Math.max(.05, Math.min(4, scale));
    cx = around.x + (cx - around.x) * old / zoom;
    cy = around.y + (cy - around.y) * old / zoom;
    viewport(); decorate();
    if (items.length) changed();
  }
  function fit() {
    const box = scene.getBBox();
    const { width, height } = paper.getBoundingClientRect();
    cx = box.x + box.width / 2;
    cy = box.y + box.height / 2;
    zoom = items.length ? Math.max(.05, Math.min(1.4, (width - 82) / (box.width + 30), (height - 210) / (box.height + 30))) : 1;
    viewport(); decorate();
  }
  const observer = new ResizeObserver(viewport);
  observer.observe(paper);
  paper.onwheel = e => {
    e.preventDefault();
    magnify(zoom * Math.exp(-e.deltaY * .0018), point(e));
  };

  function draw() {
    scene.innerHTML = picture(items, true);
    command("undo").disabled = !undo.length;
    command("redo").disabled = !redo.length;
    command("attach").disabled = !items.length;
    decorate();
  }
  function decorate() {
    const dot = (p, attrs, hot = false) =>
      `<circle cx="${p.x}" cy="${p.y}" r="${(hot ? 8 : 5) / zoom}" ${attrs} fill="${hot ? "var(--accent)" : "white"}" stroke="var(--accent)" stroke-width="${2 / zoom}"/>`;
    let content = "";
    if (selected && isNode(selected)) {
      const n = selected, { w, h } = dimensions(n), pad = 9 / zoom;
      const x = w / 2 + pad, y = h / 2 + pad;
      content += `<rect x="${n.x - x}" y="${n.y - y}" width="${2 * x}" height="${2 * y}" fill="none" stroke="var(--accent)" stroke-width="${1.5 / zoom}" rx="4" pointer-events="none"/>`;
      if (scalable(n)) content += dot({ x: n.x + x, y: n.y + y }, "data-resize");
    } else if (selected) {
      const pts = pathPoints(selected, items);
      content += `<polyline points="${pts.map(p => p.x + "," + p.y).join(" ")}" stroke="var(--accent)" stroke-width="${10 / zoom}" opacity=".18" fill="none" pointer-events="none"/>`;
      if (isLink(selected)) {
        content += dot(pts[0], 'data-end="a"') + dot(pts.at(-1), 'data-end="b"');
      }
    }
    const connecting = links.includes(tool) || drag?.end;
    if (tool === "select" || connecting) {
      for (const n of items.filter(isNode)) {
        if (!connecting && n !== selected && n !== hover) continue;
        for (const p of ports(n)) {
          const hot = p.node === magnet?.node && p.port === magnet.port;
          if (n !== selected && !connecting && selected && isLink(selected)) continue;
          const center = !p.dx && !p.dy;
          if (center && !connecting && n !== selected) continue;
          const attrs = `data-port="${p.port}" data-node="${p.node}"`;
          if (center && connecting) {
            content += `<circle cx="${p.x}" cy="${p.y}" r="${Math.max(18, 14 / zoom)}" ${attrs} fill="transparent" stroke="var(--accent)" stroke-width="${(hot ? 3 : 1) / zoom}"/>`;
          } else content += dot(center ? { x: p.x + dimensions(n).w / 2 + 9 / zoom, y: p.y } : p, attrs, hot);
        }
      }
    }
    handles.innerHTML = content;
  }
  function inspect() {
    const n = selected;
    inspector.hidden = !n && tool !== "pen";
    hint.hidden = !inspector.hidden;
    if (inspector.hidden) return;
    const label = n && isNode(n) && n.type !== "junction";
    const rotatable = label && n.type !== "text" && (ports(n).length > 1 || n.type === "ground");
    inspector.innerHTML = (label ? `<input aria-label="Label" placeholder="Label" maxlength="48" value="${esc(n.label)}">` : "") +
      (n && isLink(n) ? `<select aria-label="Line type">${links.map(t => `<option value="${t}" ${n.type === t ? "selected" : ""}>${t[0].toUpperCase() + t.slice(1)}</option>`).join("")}</select>` : "") +
      `<select aria-label="Ink colour" class="dg-colour" style="color:${n?.color || color}">${inks.map((c, i) =>
        `<option value="${c}" style="color:${c}" ${(n?.color || color) === c ? "selected" : ""}>● ${["Ink", "Blue", "Green", "Red", "Purple"][i]}</option>`).join("")}</select>` +
      (rotatable ? button("rotate", "rotate_right", "Rotate 90 degrees") : "") +
      (n ? button("duplicate", "content_copy", "Duplicate object") + button("delete", "delete", "Delete object") : "");
    const input = inspector.querySelector("input");
    if (input) {
      const before = structuredClone(items);
      input.oninput = () => {
        n.label = input.value;
        draw(); changed();
      };
      input.onchange = () => { remember(before); draw(); };
    }
    const kind = inspector.querySelector('[aria-label="Line type"]');
    if (kind) kind.onchange = () => edit(() => { n.type = kind.value; delete n.via; });
    const ink = inspector.querySelector(".dg-colour");
    ink.onchange = () => {
      if (n) edit(() => { n.color = ink.value; });
      else { color = ink.value; inspect(); }
    };
  }
  function remove(n) {
    items = items.filter(item => item !== n && item.a?.node !== n.id && item.b?.node !== n.id);
    selected = hover = null;
  }
  function snap(p, exclude) {
    magnet = null;
    let nearest = 20 / zoom;
    for (const n of items.filter(isNode)) for (const port of ports(n)) {
      if (exclude?.node === port.node && exclude.port === port.port) continue;
      const d = distance(p, port);
      if (d < nearest) { nearest = d; magnet = port; }
    }
    return magnet ? reference(magnet) : { x: grid(p.x), y: grid(p.y) };
  }
  function connectLooseEnds(n) {
    if (!circuit(n)) return;
    for (const link of items.filter(item => item.type === "wire")) for (const end of ["a", "b"]) {
      if (link[end].node) continue;
      const port = ports(n).find(p => distance(p, link[end]) < 16 / zoom);
      if (port) link[end] = reference(port);
    }
  }
  const shifted = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });
  function move(n, origin, dx, dy) {
    if (isNode(n)) Object.assign(n, shifted(origin, dx, dy));
    else if (n.type === "pen") n.points = origin.points.map(p => shifted(p, dx, dy));
    else {
      n.a = snap(shifted(resolve(origin.a, items), dx, dy));
      n.b = snap(shifted(resolve(origin.b, items), dx, dy), n.a);
      if (origin.via) n.via = { ...origin.via, ...shifted(origin.via, dx, dy) };
    }
  }
  function place(type, p) {
    const n = makeItem(type, grid(p.x), grid(p.y), color);
    items.push(n);
    selected = n;
    return n;
  }
  function focusLabel() {
    const input = inspector.querySelector("input");
    input?.focus(); input?.select();
  }
  function addPart(type, symbol, drop) {
    if (narrow()) board.classList.remove("dg-open");
    if (links.includes(type)) return choose(type);
    choose("select");
    const p = drop ? point(drop) : { x: grid(cx), y: grid(cy) };
    const right = cx + paper.clientWidth / (2 * zoom) - 64;
    while (!drop && items.some(n => isNode(n) && distance(p, n) < 60)) {
      p.x += 140;
      if (p.x > right) { p.x = grid(cx); p.y += 100; }
    }
    edit(() => {
      const part = place(type, p);
      if (symbol) part.label = symbol;
      connectLooseEnds(part);
    });
    if (!drop && p.y > cy + paper.clientHeight / (2 * zoom) - 90) fit();
    if (type === "text" || (type === "atom" && !symbol)) focusLabel();
  }

  async function showElements() {
    const { tableMarkup, activateTable } = await import("./periodic-table.js");
    if (!board.isConnected || root.querySelector(".dg-elements")) return;
    const dock = document.createElement("aside");
    dock.className = "dg-elements";
    dock.innerHTML = `<header><b>Periodic table</b><span>Drag onto the canvas</span>
      ${button("close-elements", "close", "Close periodic table")}</header>${tableMarkup(true)}`;
    root.append(dock);
    function close() {
      dispose();
      dock.remove();
      board.focus({ preventScroll: true });
    }
    const dispose = activateTable(dock, {
      target: paper, label: "Add",
      insert(symbol, drop) {
        addPart("atom", symbol, drop);
        if (!drop) close();
      },
    });
    dock.querySelector("[data-cmd]").onclick = close;
    dock.onkeydown = e => { if (e.key === "Escape") close(); };
    dock.querySelector("[data-cmd]").focus();
  }

  board.onpointerdown = e => {
    if (drag || e.button > 1) return;
    const tile = e.target.closest("[data-part-type]");
    if (!tile && !paper.contains(e.target)) return;
    e.preventDefault();
    board.focus({ preventScroll: true });
    menu.open = false;
    board.setPointerCapture(e.pointerId);
    const p = point(e);
    const before = structuredClone(items);
    const node = items.find(n => n.id === e.target.closest("[data-object]")?.dataset.object);
    const { port, end } = e.target.dataset;
    drag = { before, p, pointer: e.pointerId, x: e.clientX, y: e.clientY };
    if (tile) {
      drag.tile = tile.dataset.partType;
    } else if (tool === "pan" || e.button === 1 || (tool === "select" && !node && e.target === paper)) {
      Object.assign(drag, { pan: true, cx, cy });
      if (tool === "select") selected = null;
    } else if (tool === "erase") {
      if (node) remove(node);
    } else if (end) {
      drag.end = end;
    } else if (e.target.hasAttribute("data-resize")) {
      drag.resize = true;
    } else if (port !== undefined || links.includes(tool)) {
      const source = items.find(n => n.id === e.target.dataset.node);
      const type = links.includes(tool) ? tool : circuit(source) ? "wire" : Object.hasOwn(libraries.Chemistry, source.type) ? "single" : "line";
      const a = source ? { node: source.id, port: Number(port) } : snap(p);
      const n = place(type, p);
      n.a = a; n.b = p;
      Object.assign(drag, { end: "b", creating: true });
    } else if (tool === "pen" || tool === "text") {
      place(tool, p);
      drag.creating = true;
    } else if (node) {
      selected = node;
      drag.origin = structuredClone(node);
      if (node.type === "wire" && (node.a.node || node.b.node)) drag.axis = nearestSegment(node, items, p)?.axis;
    }
    draw();
  };
  board.onpointermove = e => {
    if (!drag) {
      const over = e.target.closest("[data-object]")?.dataset.object || e.target.dataset.node;
      const n = items.find(item => item.id === over);
      if (hover !== n && tool === "select") { hover = n; decorate(); }
      return;
    }
    if (drag.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    if (drag.pan) {
      cx = drag.cx - dx / zoom; cy = drag.cy - dy / zoom;
      viewport();
      return;
    }
    if (drag.tile && !drag.origin) {
      if (narrow()) board.classList.remove("dg-open");
      choose("select");
      drag.origin = structuredClone(place(drag.tile, { x: 0, y: 0 }));
    }
    const p = point(e);
    const n = selected;
    if (!n) return;
    if (drag.end) {
      n[drag.end] = snap(p, n[drag.end === "b" ? "a" : "b"]);
    } else if (drag.resize) {
      const w = Math.max(30, grid(2 * Math.abs(p.x - n.x) - 18 / zoom));
      const h = Math.max(30, grid(2 * Math.abs(p.y - n.y) - 18 / zoom));
      [n.w, n.h] = n.type === "circle" ? [w, w] : n.r % 180 ? [h, w] : [w, h];
    } else if (drag.axis) {
      n.via = { axis: drag.axis, x: grid(p.x), y: grid(p.y) };
    } else if (drag.origin) {
      move(n, drag.origin, grid(drag.tile ? p.x : dx / zoom), grid(drag.tile ? p.y : dy / zoom));
    } else if (n.type === "pen" && distance(n.points.at(-1), p) > 2 / zoom) {
      n.points.push({ x: Math.round(p.x), y: Math.round(p.y) });
    }
    draw();
  };
  function cancel() {
    if (drag) items = drag.before;
    drag = null;
    choose("select");
  }
  board.onpointercancel = cancel;
  board.onpointerup = e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const d = drag;
    drag = magnet = hover = null;
    if (d.pan && d.moved && items.length) changed();
    if (d.tile && !d.moved) return addPart(d.tile);
    const rect = paper.getBoundingClientRect();
    if (d.tile && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) {
      items = d.before; choose("select"); return;
    }
    if (selected && isNode(selected) && d.moved) {
      if (d.tile) spliceWire(items, selected, null, 12 / zoom);
      connectLooseEnds(selected);
    }
    if (selected && isLink(selected) && ((!d.moved && d.creating) || distance(resolve(selected.a, items), resolve(selected.b, items)) < 4)) {
      items = d.before; selected = null;
    }
    if (selected?.type === "wire" && d.end && d.moved) {
      if (d.creating) spliceWire(items, selected, "a", 12 / zoom);
      spliceWire(items, selected, d.end, 12 / zoom);
    }
    if (d.creating && tool === "pen") {
      if (selected.points.length < 2) items.pop();
      selected = null;
    }
    remember(d.before);
    if (d.creating && links.includes(tool)) selected = null;
    else if (d.creating && tool === "text") {
      const object = selected;
      choose("select");
      selected = object;
    }
    draw(); inspect();
    if (selected && (d.tile === "atom" || ((d.creating || d.tile) && selected.type === "text"))) focusLabel();
  };
  paper.ondblclick = () => { if (selected && isNode(selected)) focusLabel(); };

  async function manage(cmd, id) {
    menu.open = false;
    board.inert = true;
    try {
      await flush();
      if (cmd === "attach") {
        status.textContent = "Attaching…";
        await api(upload + draft.id, await snapshot(scene, items), true);
        status.textContent = "Attached";
        location.hash = back;
        return;
      }
      if (cmd === "remove") {
        const prompt = attached.includes(draft.id) ? "Delete this draft and remove its image from the answer?" : "Delete this draft?";
        if (!confirm(prompt)) return;
        await api(path, { id: draft.id, remove: true });
        drafts.splice(drafts.findIndex(d => d.id === draft.id), 1);
        open(drafts[0] || blank(1));
      } else if (cmd === "open") {
        open(drafts.find(d => d.id === id));
      } else {
        const next = blank(drafts.length + 1);
        if (cmd === "copy") {
          next.items = items;
          next.title = title.value.slice(0, 73) + " (copy)";
        }
        open(next);
        changed();
        await flush();
      }
    } catch (error) {
      if (!dirty()) status.textContent = "Draft saved";
      message(error.message);
    } finally { board.inert = false; }
  }
  board.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    const { cmd, group, partType, draft: id } = b.dataset;
    if (group) return library(group);
    if (partType && !e.detail) return addPart(partType);
    if (id) return manage("open", id);
    if (["new", "copy", "remove", "attach"].includes(cmd)) return manage(cmd);
    if (!cmd) return;
    menu.open = false;
    board.focus({ preventScroll: true });
    if (cmd === "library") {
      board.classList.toggle(narrow() ? "dg-open" : "dg-closed");
      return;
    }
    if (narrow()) board.classList.remove("dg-open");
    if (cmd === "periodic") return showElements();
    if (tools.some(([name]) => name === cmd)) return choose(cmd);
    if (cmd === "undo") return undoOrRedo(undo, redo);
    if (cmd === "redo") return undoOrRedo(redo, undo);
    if (cmd === "fit") {
      fit();
      if (items.length) changed();
      return;
    }
    if (cmd === "reset") return magnify(1);
    if (cmd === "plus" || cmd === "minus") return magnify(zoom * (cmd === "plus" ? 1.25 : .8));
    if (cmd === "layout") {
      edit(() => arrange(items));
      fit();
      if (items.length) changed();
      return;
    }
    if (!selected) return;
    if (cmd === "delete") edit(() => remove(selected));
    if (cmd === "rotate") edit(() => { selected.r = (selected.r + 90) % 360; });
    if (cmd === "duplicate") edit(() => {
      const copy = { ...structuredClone(selected), id: crypto.randomUUID() };
      move(copy, selected, 30, 60);
      items.push(copy);
      selected = copy;
    });
  };
  board.onkeydown = e => {
    if (e.target.matches("input, select")) {
      if (e.key === "Enter" || e.key === "Escape") board.focus();
      return;
    }
    if (e.key === "Escape") { menu.open = false; board.classList.remove("dg-open"); return cancel(); }
    if (drag) return;
    const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase();
    if (mod && key === "s") { e.preventDefault(); return flush().catch(error => message(error.message)); }
    const cmd = mod ? key === "z" ? e.shiftKey ? "redo" : "undo" : key === "d" && selected ? "duplicate" : ""
      : ({ v: "select", h: "pan", w: "wire", p: "pen", l: "line", a: "arrow", e: "erase", t: "text", delete: "delete", backspace: "delete" })[key];
    if (cmd) { e.preventDefault(); command(cmd)?.click(); }
    if (selected && key.startsWith("arrow")) {
      e.preventDefault();
      const [dx, dy] = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[key];
      const step = e.shiftKey ? 10 : 1;
      edit(() => move(selected, selected, dx * step, dy * step));
    }
  };
  library(/chem|molecul|structural formula/i.test(c.subject + " " + questions[index].prompt) ? "Chemistry" :
    /phys|circuit/i.test(c.subject + " " + questions[index].prompt) ? "Circuits" : "Shapes");
  open(drafts.find(d => d.id === window.history.state?.diagram) || drafts[0] || blank(1));
  board.focus();
  return { dirty, flush, close: () => observer.disconnect() };
}
