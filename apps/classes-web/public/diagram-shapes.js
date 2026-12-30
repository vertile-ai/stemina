// Centre-based coordinates in drawing units. Connectors reference terminals so they follow a move or rotation.
import { esc } from "./ui.js";

export const libraries = {
  Circuits: {
    cell: "Cell", battery: "Battery", resistor: "Resistor", variable: "Variable R", lamp: "Lamp",
    switch: "Switch", capacitor: "Capacitor", inductor: "Inductor", diode: "Diode", led: "LED",
    ammeter: "Ammeter", voltmeter: "Voltmeter", motor: "Motor", ac: "AC source", fuse: "Fuse",
    ground: "Ground", junction: "Junction", wire: "Wire",
  },
  Chemistry: {
    C: "Carbon", H: "Hydrogen", O: "Oxygen", N: "Nitrogen", S: "Sulfur", P: "Phosphorus",
    Cl: "Chlorine", Br: "Bromine", F: "Fluorine", OH: "Hydroxyl", CH3: "Methyl", atom: "Custom",
    single: "Single bond", double: "Double bond", triple: "Triple bond", wedge: "Wedge",
    benzene: "Benzene", hexagon: "Ring",
  },
  Shapes: {
    box: "Rectangle", oval: "Ellipse", triangle: "Triangle", diamond: "Diamond", round: "Rounded",
    circle: "Circle", line: "Line", arrow: "Arrow", dashed: "Dashed", text: "Text",
  },
};
export const links = ["line", "arrow", "dashed", "wire", "single", "double", "triple", "wedge"];
export const isLink = n => links.includes(n.type);
export const isNode = n => !isLink(n) && n.type !== "pen";
export const circuit = n => Object.hasOwn(libraries.Circuits, n.type);
const ring = n => n.type === "benzene" || n.type === "hexagon";
const atom = n => Object.hasOwn(libraries.Chemistry, n.type) && !ring(n) && isNode(n);
export const scalable = n => isNode(n) && !atom(n) && !circuit(n) && n.type !== "text";
export const inks = ["#202939", "#3346c8", "#087b72", "#c03b34", "#8a419d"];
const polar = (angle, radius) => ({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
const hex = Array.from({ length: 6 }, (_, i) => polar(i * Math.PI / 3, 1));
export const grid = x => Math.round(x / 10) * 10;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function makeItem(type, x, y, color) {
  const n = { id: crypto.randomUUID(), type, color };
  if (isLink(n)) return { ...n, a: { x: x - 50, y }, b: { x: x + 50, y } };
  if (type === "pen") return { ...n, points: [{ x, y }] };
  const [w, h] = atom(n) ? [38, 38] : type === "junction" ? [12, 12] : type === "ground" ? [40, 40]
    : circuit(n) ? [100, 44] : ring(n) ? [120, 104] : type === "circle" ? [80, 80]
    : type === "text" ? [90, 32] : [120, 80];
  const label = atom(n) ? (type === "atom" ? "R" : type === "CH3" ? "CH₃" : type) : type === "text" ? "Text" : "";
  return { ...n, x, y, w, h, r: 0, label };
}

// Only known primitives, numeric geometry and plain text from a draft enter the SVG renderer.
export function readItems(items) {
  const id = s => typeof s === "string" && /^[a-z0-9-]{1,64}$/.test(s);
  const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  const end = p => p?.node ? id(p.node) && Number.isInteger(p.port) : point(p);
  for (const n of items) {
    const valid = id(n.id) && typeof n.type === "string" && inks.includes(n.color) && (isLink(n) ? end(n.a) && end(n.b) && (n.via == null || point(n.via))
      : n.type === "pen" ? Array.isArray(n.points) && n.points.length && n.points.every(point)
      : Object.values(libraries).some(lib => Object.hasOwn(lib, n.type)) && point(n) && Number.isFinite(n.w) &&
        Number.isFinite(n.h) && [0, 90, 180, 270].includes(n.r) && typeof n.label === "string");
    if (!valid) throw Error("This diagram contains an invalid shape.");
  }
  return items;
}

export function ports(n) {
  const w = n.w / 2, h = n.h / 2;
  const local = n.type === "ground" ? [[0, -h]]
    : atom(n) || n.type === "junction" ? [[0, 0]]
    : ring(n) ? hex.map(p => [p.x * w, p.y * h / Math.sin(Math.PI / 3)])
    : circuit(n) ? [[-w, 0], [w, 0]] : [[-w, 0], [w, 0], [0, -h], [0, h]];
  return local.map(([x, y], port) => {
    for (let r = 0; r < n.r; r += 90) [x, y] = [-y, x];
    return { node: n.id, port, x: n.x + x, y: n.y + y, dx: Math.sign(x), dy: Math.sign(y) };
  });
}
export function resolve(p, items) {
  if (!p.node) return p;
  const n = items.find(n => n.id === p.node && isNode(n));
  const pin = n && ports(n)[p.port];
  if (!pin) throw Error("A connection has a missing terminal.");
  return pin;
}
export const reference = p => p.node ? { node: p.node, port: p.port } : { x: p.x, y: p.y };

const symbols = {
  cell: "M-50 0H-6 M-6 -20V20 M6 -10V10 M6 0H50",
  battery: "M-50 0H-15 M-15 -20V20 M-5 -10V10 M5 -20V20 M15 -10V10 M15 0H50",
  resistor: "M-50 0H-26V-10H26V10H-26V0 M26 0H50",
  variable: "M-50 0H-26V-10H26V10H-26V0 M26 0H50 M-20 20L20 -20 M9 -18L20 -20L18 -9",
  lamp: "M-50 0H-20 M20 0H50 M-14 -14L14 14 M-14 14L14 -14",
  switch: "M-50 0H-19 M-14 -2L13 -18 M19 0H50",
  capacitor: "M-50 0H-6 M-6 -19V19 M6 -19V19 M6 0H50",
  inductor: "M-50 0H-28 a7 9 0 0 1 14 0 a7 9 0 0 1 14 0 a7 9 0 0 1 14 0 a7 9 0 0 1 14 0 H50",
  diode: "M-50 0H-13 V-15 L13 0 -13 15V0 M13 -15V15M13 0H50",
  led: "M-50 0H-13 V-15 L13 0 -13 15V0 M13 -15V15M13 0H50 M-1 -13L8 -22H2 M8 -22V-16 M14 -13L23 -22H17 M23 -22V-16",
  ground: "M0 -20V2 M-17 2H17 M-11 9H11 M-5 16H5",
  fuse: "M-50 0H50M-24 -10H24V10H-24Z",
  ac: "M-50 0H-20 M20 0H50 M-12 0Q-6 -16 0 0T12 0",
};
const text = (value, y, size = 17) => `<text y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-size="${size}" font-weight="500" stroke="none" fill="currentColor">${esc(value)}</text>`;
function symbol(n) {
  const x = n.w / 2, y = n.h / 2;
  if (atom(n)) return `<rect x="${-Math.max(13, n.label.length * 8)}" y="-14" width="${Math.max(26, n.label.length * 16)}" height="28" rx="7" fill="white" stroke="none"/>${text(n.label, 0, 24)}`;
  if (ring(n)) {
    const pts = hex.map(p => [x * p.x, y * p.y / Math.sin(Math.PI / 3)]);
    const inside = n.type === "benzene" ? [0, 2, 4].map(i => `M${pts[i].map(v => v * .78)}L${pts[i + 1].map(v => v * .78)}`).join("") : "";
    return `<path d="M${pts.join("L")}Z${inside}"/>`;
  }
  if (n.type === "text") return text(n.label, 0, 20);
  if (n.type === "junction") return '<circle r="5" fill="currentColor"/>';
  if (circuit(n)) {
    const meter = { ammeter: "A", voltmeter: "V", motor: "M" }[n.type];
    const circle = meter || n.type === "ac" || n.type === "lamp";
    return (circle ? '<circle r="20"/>' : "") + `<path d="${symbols[n.type] || "M-50 0H-20 M20 0H50"}"/>` +
      (meter ? `<g transform="rotate(${-n.r})">${text(meter, 0, 22)}</g>` : "") +
      (n.type === "switch" ? '<circle cx="-16" r="3"/><circle cx="16" r="3"/>' : "");
  }
  if (n.type === "triangle") return `<path d="M0 ${-y}L${x} ${y}H${-x}Z"/>`;
  if (n.type === "diamond") return `<path d="M0 ${-y}L${x} 0 0 ${y} ${-x} 0Z"/>`;
  if (n.type === "circle" || n.type === "oval") return `<ellipse rx="${x}" ry="${y}"/>`;
  return `<rect x="${-x}" y="${-y}" width="${n.w}" height="${n.h}" rx="${n.type === "round" ? 18 : 2}"/>`;
}
export function dimensions(n) {
  const [w, h] = n.r % 180 ? [n.h, n.w] : [n.w, n.h];
  return { w: atom(n) || n.type === "text" ? Math.max(w, n.label.length * 16) : w, h };
}
export function nodeSVG(n) {
  const label = n.type === "text" || atom(n) || !n.label ? "" :
    circuit(n) && n.r % 180 ? `<g transform="translate(${n.h / 2 + 14 + n.label.length * 5} 0)">${text(n.label, 0)}</g>` :
    text(n.label, circuit(n) || ring(n) ? -dimensions(n).h / 2 - 16 : n.type === "triangle" ? n.h / 5 : 0);
  return `<g transform="translate(${n.x} ${n.y})" fill="white"><g transform="rotate(${n.r})">${symbol(n)}</g>${label}</g>`;
}

function wirePath(a, b, via) {
  // Leave pins in their outward direction. Facing pins share a trunk, back-facing pins loop around the row.
  const lead = p => ({ x: p.x + (p.dx || 0) * 22, y: p.y + (p.dy || 0) * 22 });
  const u = lead(a), v = lead(b);
  const horizontal = a.dx || b.dx || (!a.dy && !b.dy);
  if (via) return via.axis === "x"
    ? [a, u, { x: via.x, y: u.y }, { x: via.x, y: v.y }, v, b]
    : [a, u, { x: u.x, y: via.y }, { x: v.x, y: via.y }, v, b];
  if (!a.dx && !a.dy && !b.dx && !b.dy && (a.x === b.x || a.y === b.y)) return [a, b];
  // A junction or a loose end has no prescribed approach direction. Avoid an unnecessary second bend.
  if (!b.dx && !b.dy && (a.dx || a.dy)) {
    if (a.dx && (b.x - a.x) * a.dx >= 0) return [a, { x: b.x, y: a.y }, b];
    if (a.dy && (b.y - a.y) * a.dy >= 0) return [a, { x: a.x, y: b.y }, b];
  }
  if (!a.dx && !a.dy && (b.dx || b.dy)) return wirePath(b, a).reverse();
  if (a.dx && a.dx === b.dx && Math.abs(u.y - v.y) > 50) {
    const x = a.dx < 0 ? Math.min(u.x, v.x) : Math.max(u.x, v.x);
    return [a, { x, y: a.y }, { x, y: b.y }, b];
  }
  if (a.dy && a.dy === b.dy && Math.abs(u.x - v.x) > 50) {
    const y = a.dy < 0 ? Math.min(u.y, v.y) : Math.max(u.y, v.y);
    return [a, { x: a.x, y }, { x: b.x, y }, b];
  }
  if (a.dx && b.dy) return [a, u, { x: v.x, y: u.y }, v, b];
  if (a.dy && b.dx) return [a, u, { x: u.x, y: v.y }, v, b];
  if (horizontal) {
    if (a.dx * (v.x - u.x) < 0 || b.dx * (u.x - v.x) < 0) {
      const y = Math.abs(u.y - v.y) < 100 ? Math.max(a.y, b.y) + 80 : (a.y + b.y) / 2;
      return [a, u, { x: u.x, y }, { x: v.x, y }, v, b];
    }
    if (a.y === b.y) return [a, b];
    const x = (u.x + v.x) / 2;
    return [a, { x, y: a.y }, { x, y: b.y }, b];
  }
  if (a.dy * (v.y - u.y) < 0 || b.dy * (u.y - v.y) < 0) {
    const x = Math.abs(u.x - v.x) < 100 ? Math.max(a.x, b.x) + 80 : (a.x + b.x) / 2;
    return [a, u, { x, y: u.y }, { x, y: v.y }, v, b];
  }
  const y = (u.y + v.y) / 2;
  return [a, { x: a.x, y }, { x: b.x, y }, b];
}
// The same projection identifies a segment to drag, a branch point, or a place to insert a component.
export function nearestSegment(n, items, p) {
  const path = pathPoints(n, items);
  let best = null;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (!distance(a, b)) continue;
    const clamp = k => Math.min(Math.max(a[k], b[k]), Math.max(Math.min(a[k], b[k]), p[k]));
    const point = { x: clamp("x"), y: clamp("y") };
    const d = distance(p, point);
    if (!best || d < best.d) best = { a, b, point, d, axis: a.x === b.x ? "x" : "y" };
  }
  return best;
}

export function spliceWire(items, part, end, tolerance) {
  const branch = part.type === "wire";
  if (branch ? part[end].node : !circuit(part) || part.type === "ground") return;
  const p = branch ? part[end] : part;
  let hit, wire;
  for (const n of items) {
    if (n.type !== "wire" || n === part || n.a.node === part.id || n.b.node === part.id) continue;
    const nearest = nearestSegment(n, items, p);
    if (nearest && nearest.d <= tolerance && (!hit || nearest.d < hit.d)) {
      hit = nearest;
      wire = n;
    }
  }
  if (!hit) return;
  const dot = branch || part.type === "junction";
  const clearance = dot ? 6 : 54;
  if (distance(hit.point, hit.a) < clearance || distance(hit.point, hit.b) < clearance) return;
  const inserted = branch ? makeItem("junction", hit.point.x, hit.point.y, wire.color) : part;
  Object.assign(inserted, hit.point);
  if (!dot) inserted.r = hit.axis === "x" ? 90 : 0;
  const pins = ports(inserted).sort((a, b) => distance(a, hit.a) - distance(b, hit.a));
  if (branch) {
    items.push(inserted);
    part[end] = reference(pins[0]);
  }
  const next = makeItem("wire", 0, 0, wire.color);
  next.a = reference(pins.at(-1));
  next.b = wire.b;
  wire.b = reference(pins[0]);
  delete wire.via;
  items.push(next);
}
export function pathPoints(n, items) {
  if (n.type === "pen") return n.points;
  const a = resolve(n.a, items), b = resolve(n.b, items);
  return n.type === "wire" ? wirePath(a, b, n.via) : [a, b];
}
const pathData = pts => "M" + pts.map(p => p.x + "," + p.y).join("L");
function lineSVG(n, pts, interactive) {
  const a = pts[0], b = pts.at(-1);
  const hit = interactive ? `<path d="${pathData(pts)}" stroke="transparent" stroke-width="16" fill="none"/>` : "";
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const length = distance(a, b);
  const straight = `<path d="${pathData(pts)}" fill="none"${n.type === "dashed" ? ' stroke-dasharray="8 7"' : ""}/>`;
  if (n.type === "arrow") return hit + straight + `<path transform="translate(${b.x} ${b.y}) rotate(${angle})" d="M-13 -6L0 0 -13 6" fill="none"/>`;
  if (n.type === "wedge") return hit + `<path transform="translate(${a.x} ${a.y}) rotate(${angle})" d="M0 0L${length} -8V8Z" fill="currentColor"/>`;
  if (n.type === "double" || n.type === "triple") {
    const d = n.type === "double" ? 4 : 7;
    return hit + `<path transform="translate(${a.x} ${a.y}) rotate(${angle})" d="M0 ${-d}H${length}M0 ${d}H${length}"/>` + (n.type === "triple" ? straight : "");
  }
  return hit + straight;
}
export function picture(items, interactive = false) {
  return [...items.filter(isLink), ...items.filter(n => !isLink(n))].map(n => {
    const hit = interactive && isNode(n) ? `<rect transform="translate(${n.x} ${n.y}) rotate(${n.r})" x="${-n.w/2}" y="${-n.h/2}" width="${n.w}" height="${n.h}" fill="transparent" stroke="none"/>` : "";
    const body = isNode(n) ? hit + nodeSVG(n) : lineSVG(n, pathPoints(n, items), interactive);
    return `<g color="${n.color}" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" data-object="${n.id}">${body}</g>`;
  }).join("");
}
export function miniature(type) {
  const n = makeItem(type, 0, 0, inks[0]);
  const size = atom(n) ? 62 : isLink(n) || circuit(n) ? 116 : 156;
  return `<svg aria-hidden="true" viewBox="${-size / 2} ${-size * .4} ${size} ${size * .8}">${picture([n])}</svg>`;
}

// Branches between two junctions share the same rails. Keep their vertical order and each terminal's identity.
function parallel(group, wires, x, y) {
  const junctions = group.filter(n => n.type === "junction").sort((a, b) => a.x - b.x);
  if (junctions.length !== 2) return 0;
  const [left, right] = junctions;
  const rows = [], used = new Set([left, right]);
  const opposite = (w, n) => w.a.node === n.id ? w.b : w.b.node === n.id ? w.a : null;
  for (const wire of wires) {
    let pin = opposite(wire, left);
    if (!pin) continue;
    const row = [];
    while (pin.node !== right.id) {
      const n = group.find(n => n.id === pin.node);
      if (!n || used.has(n)) return 0;
      used.add(n);
      row.push({ n, port: pin.port });
      const exit = 1 - pin.port;
      const next = wires.find(w => (w.a.node === n.id && w.a.port === exit) || (w.b.node === n.id && w.b.port === exit));
      if (!next) return 0;
      pin = opposite(next, n);
    }
    if (!row.length) return 0;
    rows.push(row);
  }
  if (used.size !== group.length || rows.length < 2) return 0;
  const average = row => row.reduce((sum, item) => sum + item.n.y, 0) / row.length;
  rows.sort((a, b) => average(a) - average(b));
  const width = Math.max(...rows.map(row => row.length)) * 200;
  left.x = x;
  right.x = x + width;
  left.y = right.y = y + 75 * (rows.length - 1);
  rows.forEach((row, i) => row.forEach(({ n, port }, j) => {
    n.x = x + width / 2 + 200 * (j - (row.length - 1) / 2);
    n.y = y + i * 150;
    n.r = port ? 180 : 0;
  }));
  return rows.length * 150;
}

// Follow a series circuit terminal by terminal. The return leg of a loop runs right to left.
function circuitLayout(group, items, x, y) {
  if (!group.every(circuit)) return 0;
  const wires = items.filter(n => isLink(n) && n.a.node && n.b.node && group.some(p => p.id === n.a.node));
  if (group.some(n => ports(n).length !== 2)) return parallel(group, wires, x, y);
  const mates = new Map();
  for (const { a, b } of wires) {
    const left = a.node + ":" + a.port, right = b.node + ":" + b.port;
    if (mates.has(left) || mates.has(right)) return 0;
    mates.set(left, b);
    mates.set(right, a);
  }
  const start = group.find(n => !mates.has(n.id + ":0") || !mates.has(n.id + ":1"));
  const loop = !start;
  let current = start || group.find(n => ["cell", "battery", "ac"].includes(n.type)) || group[0];
  let out = mates.has(current.id + ":1") ? 1 : 0;
  const top = loop ? Math.floor(group.length / 2) : group.length;
  const bottom = group.length - top;
  for (let i = 0; i < group.length; i++) {
    const forward = i < top;
    current.r = out === (forward ? 1 : 0) ? 0 : 180;
    current.x = x + 210 * (forward ? i + (Math.max(top, bottom) - top) / 2 : group.length - 1 - i);
    current.y = y + (forward ? 0 : 200);
    const next = mates.get(current.id + ":" + out);
    if (!next) break;
    out = 1 - next.port;
    current = group.find(n => n.id === next.node);
  }
  return loop ? 360 : 160;
}

// Lay out each connected group together, following the edges rather than the order shapes were added.
export function arrange(items) {
  const nodes = items.filter(isNode);
  if (!nodes.length) return;
  const adj = new Map(nodes.map(n => [n.id, []]));
  for (const link of items.filter(isLink)) {
    if (link.type === "wire") delete link.via;
    if (link.a.node && link.b.node) {
      adj.get(link.a.node).push(link.b.node);
      adj.get(link.b.node).push(link.a.node);
    }
  }
  const remaining = new Set(nodes.map(n => n.id));
  const ordered = nodes.slice().sort((a, b) => a.x - b.x);
  const degree = n => adj.get(n.id).length;
  let y = Math.min(...nodes.map(n => n.y));
  const x = Math.min(...nodes.map(n => n.x));
  const loose = [];
  while (remaining.size) {
    const first = ordered.find(n => remaining.has(n.id) && degree(n) === 1) || ordered.find(n => remaining.has(n.id));
    if (!degree(first)) { loose.push(first); remaining.delete(first.id); continue; }
    const group = [], queue = [first];
    while (queue.length) {
      const n = queue.shift();
      if (!remaining.delete(n.id)) continue;
      group.push(n);
      for (const id of adj.get(n.id)) queue.push(nodes.find(o => o.id === id));
    }
    const rows = circuitLayout(group, items, x, y);
    if (rows) { y += rows; continue; }
    const molecular = group.every(n => atom(n) || ring(n));
    const width = Math.max(molecular ? 90 : 180, ...group.map(n => dimensions(n).w + 50));
    const height = Math.max(molecular ? 80 : 160, ...group.map(n => dimensions(n).h + 52));
    if (group.every(n => degree(n) === 2) && group.length >= 3) {
      // A ring has no end to start from. Walk around it in bond order.
      const radius = Math.max(width, height) / (2 * Math.sin(Math.PI / group.length));
      const seen = new Set();
      let current = first;
      while (current && !seen.has(current.id)) {
        const offset = polar(2 * Math.PI * seen.size / group.length, radius);
        current.x = Math.round(x + radius + offset.x);
        current.y = Math.round(y + radius + offset.y);
        seen.add(current.id);
        current = group.find(n => !seen.has(n.id) && adj.get(current.id).includes(n.id));
      }
      y += 2 * radius + height;
    } else {
      // Put the main chain on one line. Branches use the free space above and below their parent.
      const from = n => adj.get(n.id).map(id => group.find(o => o.id === id));
      function longest(start) {
        const seen = new Set([start.id]), paths = [[start]];
        for (const path of paths) for (const n of from(path.at(-1))) {
          if (!seen.has(n.id)) { seen.add(n.id); paths.push([...path, n]); }
        }
        return paths.at(-1);
      }
      const chain = longest(longest(first).at(-1));
      if (chain[0].x > chain.at(-1).x) chain.reverse();
      const used = new Set(chain);
      const positions = chain.map((n, col) => ({ n, col, row: 0 }));
      const occupied = (col, row) => positions.some(p => p.col === col && p.row === row);
      for (const { n, col, row } of positions) {
        for (const branch of from(n)) {
          if (used.has(branch)) continue;
          used.add(branch);
          let offset = 1;
          while (occupied(col, row - offset) && occupied(col, row + offset)) offset++;
          positions.push({ n: branch, col, row: row + (occupied(col, row - offset) ? offset : -offset) });
        }
      }
      const min = Math.min(...positions.map(p => p.row));
      for (const { n, col, row } of positions) {
        n.x = x + width * col;
        n.y = y + height * (row - min);
      }
      y += height * (1 + Math.max(...positions.map(p => p.row)) - min);
    }
  }
  const w = Math.max(180, ...loose.map(n => dimensions(n).w + 50));
  const h = Math.max(130, ...loose.map(n => dimensions(n).h + 50));
  loose.forEach((n, i) => { n.x = x + (i % 4) * w; n.y = y + Math.floor(i / 4) * h; });
}
