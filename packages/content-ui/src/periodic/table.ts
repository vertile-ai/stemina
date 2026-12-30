import { bySymbol, composition, elements, phase, plainDigits, position, shells, subscripts, type ElementData } from './chemistry';
import nuclides from './isotopes.json';
import './table.css';

// IAEA LiveChart ground states, https://nds.iaea.org/relnsd/v1/data?fields=ground_states&nuclides=all
type Isotope = [massNumber: number, massU: number | null, abundancePct: number | null, halfLife: string, decay: string];
const isotopes = nuclides as Isotope[][];
const families = ['Alkali metal', 'Alkaline earth metal', 'Transition metal', 'Post-transition metal',
  'Metalloid', 'Nonmetal', 'Halogen', 'Noble gas', 'Lanthanide', 'Actinide'];
const properties = {
  weight: 'Atomic weight', en: 'Electronegativity (Pauling)', radius: 'Atomic radius (pm)',
  ion: 'First ionisation energy (eV)', affinity: 'Electron affinity (eV)', density: 'Density (g/cm³)',
  melt: 'Melting point (K)', boil: 'Boiling point (K)', year: 'Year discovered'
};
type Property = keyof typeof properties;
const modes = ['Properties', 'Electrons', 'Isotopes', 'Compounds'];
const familyClass = (e: ElementData) => 'pt-f' + families.indexOf(e.family);
const config = (e: ElementData) => e.config.replace(/([spdf])(\d+)/g, '$1<sup>$2</sup>');
const number = (n: number) => Number(n.toPrecision(7)).toString();
const button = (action: string, body: string, extra = '') =>
  `<button type="button" data-track="periodic.${action}" data-pt="${action}" ${extra}>${body}</button>`;

function orbit(e: ElementData) {
  const counts = shells(e);
  return `<svg viewBox="-55 -55 110 110" class="pt-orbit" role="img" aria-label="Electrons per shell: ${counts.join(', ')}">
    <circle r="8" fill="currentColor"/>${counts.map((count, i) => {
      const r = 11 + 39 * (i + 1) / counts.length;
      return `<circle r="${r}" fill="none" stroke="currentColor" opacity=".4"/>
        ${Array.from({ length: count }, (_, j) => {
          const a = 2 * Math.PI * j / count + i * .4;
          return `<circle cx="${(r * Math.sin(a)).toFixed(2)}" cy="${(r * Math.cos(a)).toFixed(2)}" r="2.7" fill="currentColor"/>`;
        }).join('')}`;
    }).join('')}</svg>`;
}

function isotopeCount(e: ElementData) {
  const n = isotopes[e.z - 1].length;
  return n === 1 ? '1 isotope' : n + ' isotopes';
}

function summary(e: ElementData, mode: string, picker: boolean) {
  const { period, group } = position(e.z);
  const subtitle = mode === 'Electrons' ? `Shells · ${shells(e).join(' · ')}`
    : mode === 'Isotopes' ? `${isotopeCount(e)} · ${isotopes[e.z - 1].filter(i => i[3] === 'Stable').length} stable`
    : `${e.family} · Period ${period}${group ? ' · Group ' + group : ''}`;
  return `<div class="pt-sample ${familyClass(e)}"><small>${e.z}</small><strong>${e.symbol}</strong>${e.weight}</div>
    <div class="pt-id"><strong>${e.name}</strong>${picker ? '' : button('details', 'Details ↓')}<div>${subtitle}</div><span>${config(e)}</span></div>${orbit(e)}`;
}

function facts(entries: [string, string | number | null][]) {
  return `<dl class="pt-facts">${entries.map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${value ?? '—'}</dd></div>`).join('')}</dl>`;
}

function detail(e: ElementData, mode: string) {
  if (mode === 'Isotopes') {
    const rows = isotopes[e.z - 1];
    return `<h3>${e.name} · ${isotopeCount(e)}</h3>
      <div class="pt-scroll"><table><thead><tr><th>Isotope</th><th>Neutrons</th><th>Mass (u)</th><th>Abundance</th><th>Half-life</th><th>Main decay</th></tr></thead>
      <tbody>${rows.map(([a, mass, abundance, life, decay]) => `<tr><th><sup>${a}</sup>${e.symbol}</th><td>${a - e.z}</td><td>${mass ?? '—'}</td><td>${abundance === null ? '—' : abundance + '%'}</td><td>${life || '—'}</td><td>${decay || '—'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (mode === 'Electrons') {
    return `<h3>${e.name} · ${e.z} electrons</h3><div class="pt-electrons">${orbit(e)}${facts([
      ['Electron configuration', config(e)], ['Shells (inner to outer)', shells(e).join(' · ')],
      ['Oxidation states', e.oxidation || null], [properties.ion, e.ion], [properties.en, e.en], [properties.affinity, e.affinity]
    ])}</div>`;
  }
  return `<h3>${e.name} · ${e.symbol}</h3>${facts([
    ['Atomic number', e.z], [e.weight.startsWith('[') ? 'Representative mass number' : 'Atomic weight', e.weight],
    ['Standard state', e.state], ['Electron configuration', config(e)], ['Electrons per shell', shells(e).join(' · ')],
    ['Oxidation states', e.oxidation || null], ...Object.entries(properties).slice(1).map(([key, label]): [string, string | number | null] => [label, e[key as Property]])
  ])}`;
}

const initial = elements[5];
const grid = Array.from({ length: 18 }, (_, i) => `<span style="grid-area:1 / ${i + 2}">${i + 1}</span>`).join('')
  + Array.from({ length: 7 }, (_, i) => `<span style="grid-area:${i + 2} / 1">${i + 1}</span>`).join('')
  + `<span class="pt-range pt-f8" style="grid-area:7 / 4">57–71</span><span class="pt-range pt-f9" style="grid-area:8 / 4">89–103</span>
    <span class="pt-series" style="grid-area:10 / 1 / 11 / 5">Lanthanides</span><span class="pt-series" style="grid-area:11 / 1 / 12 / 5">Actinides</span>`
  + elements.map(e => {
    const { column, row } = position(e.z);
    return button('element', `<small>${e.z}</small><b>${e.symbol}</b><span>${e.name}</span><small>${e.weight}</small>`,
      `class="pt-cell ${familyClass(e)}" style="grid-area:${row + (row > 7 ? 2 : 1)} / ${column + 1}" draggable="true" data-symbol="${e.symbol}" title="${e.z} · ${e.name} · ${e.weight}" aria-label="${e.z} ${e.name} (${e.symbol})" aria-pressed="${e === initial}"`);
  }).join('');

// Only the fixed, local element data goes into the prerendered markup. Formula input stays in the DOM.
export function tableMarkup(picker = false) {
  return `<div class="pt-root">
    <div class="pt-tools">
      ${picker ? '' : `<div class="pt-tabs">${modes.map(m => button('mode', m, `aria-pressed="${m === modes[0]}"`)).join('')}</div>`}
      <label class="pt-search"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
        <input type="search" data-track="periodic.search" aria-label="Find by element name, symbol or atomic number" placeholder="Name, symbol or number" autocomplete="off"></label>
      ${picker ? button('use', 'Insert C') : `<select data-track="periodic.colour" aria-label="Colour by">
        <option value="family">Family</option><option value="state">State at temperature</option>
        ${Object.entries(properties).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select>`}
      ${button('zoom', 'Enlarge', 'aria-pressed="false"')}
    </div>
    <div class="pt-notice" role="status"></div>
    ${picker ? '' : `<label class="pt-temp" hidden>Temperature <span><input type="range" min="0" max="6500" value="298" data-track="periodic.temperature"><output>298 K</output></span></label>`}
    <div class="pt-stage"><div class="pt-grid">${grid}</div>
      <div class="pt-centre"><div class="pt-summary" aria-live="polite">${summary(initial, modes[0], picker)}</div>
        ${picker ? '' : `<div class="pt-builder"><input autocapitalize="off" aria-label="Build a chemical formula" data-track="periodic.formula" placeholder="Drop elements here or type a formula" maxlength="128" autocomplete="off" spellcheck="false">
          ${button('clear', '×', 'aria-label="Clear formula" hidden')}<div class="pt-result"><output></output><small role="status"></small></div></div>`}
      </div>
    </div>
    ${picker ? '' : `<div class="pt-legend">${families.map((f, i) => button('family', f, `class="pt-f${i}" aria-pressed="false"`)).join('')}</div>
    <section class="pt-detail" tabindex="-1">${detail(initial, modes[0])}</section>
    <div class="pt-note">[ ] marks a representative isotope’s mass number. A dash means no value is listed. Temperature estimates use tabulated phase changes.
      <br>Data from <a href="https://ciaaw.org/abridged-atomic-weights.htm" target="_blank" rel="noopener">CIAAW</a>,
      <a href="https://pubchem.ncbi.nlm.nih.gov/ptable/" target="_blank" rel="noopener">PubChem</a> and
      <a href="https://iaea-nds.github.io/lc_api_notebook/" target="_blank" rel="noopener">IAEA LiveChart</a>.</div>`}
  </div>`;
}


type Destination = {
  label: string;
  target: HTMLElement;
  insert: (symbol: string, point?: { clientX: number; clientY: number }) => void;
};

export function activateTable(host: HTMLElement, options?: Destination | { account: string }) {
  const destination = options && 'target' in options ? options : undefined;
  // Only the standalone calculator keeps a local draft. Lesson answers and diagrams use their own saves.
  const draftKey = 'stemina.periodic.formula.' + (options && 'account' in options ? options.account : 'public');
  const root = host.querySelector<HTMLElement>('.pt-root')!;
  const find = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const cells = [...root.querySelectorAll<HTMLButtonElement>('.pt-cell')];
  const search = find<HTMLInputElement>('.pt-search input');
  const formula = find<HTMLInputElement>('.pt-builder input');
  const colour = find<HTMLSelectElement>('select');
  const legend = find('.pt-legend');
  const familyKey = legend?.innerHTML;
  const output = find('.pt-detail');
  let current = initial, mode = modes[0], family = '';

  function calculate() {
    const value = plainDigits(formula.value.trim());
    const result = find('.pt-builder output');
    find('[data-pt="clear"]').hidden = !formula.value;
    result.textContent = '';
    if (!value) {
      output.innerHTML = '<h3>Build a compound</h3>Tap or drag elements into the formula above. Type counts, brackets or a hydrate separator, e.g. Ca(OH)₂ or CuSO₄·5H₂O.';
      return;
    }
    try {
      const parts = composition(value);
      const known = parts.every(p => p.mass !== null);
      const total = parts.reduce((sum, p) => sum + (p.mass ?? 0), 0);
      result.textContent = known ? number(total) + ' g/mol' : 'No standard weight';
      output.innerHTML = `<h3></h3>${facts(parts.map(p => [p.name, `${p.symbol} × ${p.count}${known ? ' · ' + (100 * p.mass! / total).toFixed(2) + '%' : ''}`]))}
        ${known ? 'Percentages are by mass.' : 'A standard atomic weight is unavailable for one or more elements.'}`;
      find('.pt-detail h3').textContent = subscripts(value).replace(/([·.])([₀-₉]+)/g, plainDigits) + ' · ' + result.textContent;
    } catch {
      result.textContent = 'Check formula';
      output.textContent = 'Check the element symbols, brackets and counts. Try Ca(OH)2 or CuSO4·5H2O.';
    }
  }

  function select(e: ElementData, tab = mode) {
    cells[current.z - 1].setAttribute('aria-pressed', 'false');
    current = e;
    mode = tab;
    cells[e.z - 1].setAttribute('aria-pressed', 'true');
    find('.pt-summary').innerHTML = summary(e, tab, !!destination);
    if (destination) {
      find('[data-pt="use"]').textContent = destination.label + ' ' + current.symbol;
      return;
    }
    for (const b of root.querySelectorAll('[data-pt="mode"]')) b.setAttribute('aria-pressed', String(b.textContent === tab));
    if (tab === 'Compounds') calculate();
    else output.innerHTML = detail(e, tab);
  }

  function updateFormula(element = current) {
    select(element, 'Compounds');
    const status = find('.pt-result small');
    try {
      if (formula.value) localStorage.setItem(draftKey, formula.value);
      else localStorage.removeItem(draftKey);
      status.textContent = formula.value ? 'Saved on this device' : '';
    } catch {
      status.textContent = 'Could not save locally';
    }
  }

  function add(symbol: string) {
    if (formula.value.length + symbol.length > formula.maxLength) return;
    formula.setRangeText(symbol, formula.selectionStart!, formula.selectionEnd!, 'end');
    updateFormula(bySymbol.get(symbol)!);
  }

  function filter() {
    const q = search.value.trim().toLowerCase().replace('aluminum', 'aluminium').replace('cesium', 'caesium');
    const matches = elements.filter(e => (!family || e.family === family) && (!q ||
      e.name.toLowerCase().includes(q) || e.symbol.toLowerCase().startsWith(q) || String(e.z) === q));
    cells.forEach((c, i) => c.classList.toggle('pt-muted', !matches.includes(elements[i])));
    find('.pt-notice').textContent = matches.length ? '' : 'No matching element';
    for (const b of root.querySelectorAll('[data-pt="family"]')) b.setAttribute('aria-pressed', String(b.textContent === family));
    if (matches.length && (q || !matches.includes(current))) {
      select(matches.find(e => e.symbol.toLowerCase() === q || String(e.z) === q) ?? matches[0]);
    }
  }

  function paint() {
    const key = colour.value;
    const k = Number(find<HTMLInputElement>('.pt-temp input').value);
    const temp = find('.pt-temp');
    temp.hidden = key !== 'state';
    temp.style.setProperty('--k', String(k / 6500));
    find('.pt-temp output').textContent = k + ' K';
    const values = elements.map(e => {
      const value = e[key as Property];
      return value === null || !Number.isFinite(+value) ? null : +value;
    });
    const known = values.filter(v => v !== null);
    const min = Math.min(...known), max = Math.max(...known);
    const phases: Record<string, string> = { Solid: '#c5dcfa', Liquid: '#91e6db', Gas: '#fdd9ad', Unknown: '#e8ebef' };
    legend.innerHTML = key === 'family' ? familyKey : key === 'state'
      ? Object.entries(phases).map(([state, bg]) => `<span style="--pt-fill:${bg}">${state}</span>`).join('')
      : `${properties[key as Property]} ${min} <i></i> ${max} · Grey indicates no numeric value`;
    cells.forEach((cell, i) => {
      const e = elements[i], v = values[i];
      const state = phase(e, k);
      const label = key === 'family' ? e.weight : key === 'state' ? state : e[key as Property] ?? '—';
      const fill = key === 'state' ? phases[state] : v === null ? '#e8ebef'
        : `color-mix(in srgb, #e9f7ff, #5e9edb ${100 * (v - min) / (max - min)}%)`;
      cell.style.setProperty('--pt-fill', key === 'family' ? '' : fill);
      cell.lastElementChild!.textContent = typeof label === 'number' ? String(+label.toPrecision(4)) : label;
      cell.title = `${e.z} · ${e.name} · ${label}`;
    });
  }

  search.oninput = () => { family = ''; filter(); };
  search.onkeydown = ev => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    if (find('.pt-notice').textContent) return;
    if (destination) destination.insert(current.symbol);
    else if (mode === 'Compounds') add(current.symbol);
    else cells[current.z - 1].focus();
    search.select();
  };
  if (destination) select(current);
  else {
    colour.onchange = () => { family = ''; filter(); paint(); };
    find('.pt-temp input').oninput = paint;
    const status = find('.pt-result small');
    try {
      formula.value = (localStorage.getItem(draftKey) ?? '').slice(0, formula.maxLength);
    } catch {
      status.textContent = 'Local saving unavailable';
    }
    if (formula.value) {
      const last = formula.value.match(/[A-Z][a-z]?/g)?.at(-1);
      select(bySymbol.get(last ?? '') ?? current, 'Compounds');
      status.textContent = 'Saved on this device';
    }
    formula.oninput = () => updateFormula();
    formula.onkeydown = ev => { if (ev.key === 'Enter') ev.preventDefault(); };
  }
  root.onclick = ev => {
    const b = (ev.target as Element).closest<HTMLButtonElement>('[data-pt]');
    if (!b) return;
    switch (b.dataset.pt) {
      case 'element': {
        const e = bySymbol.get(b.dataset.symbol!)!;
        if (search.value || (family && family !== e.family)) {
          search.value = family = '';
          filter();
        }
        if (mode === 'Compounds') add(e.symbol);
        else select(e);
        break;
      }
      case 'mode':
        select(current, b.textContent!);
        if (mode === 'Compounds') formula.focus();
        break;
      case 'details':
        output.focus({ preventScroll: true });
        output.scrollIntoView({ block: 'start' });
        break;
      case 'use': destination!.insert(current.symbol); break;
      case 'clear': formula.value = ''; updateFormula(); formula.focus(); break;
      case 'family':
        family = family === b.textContent ? '' : b.textContent!;
        search.value = '';
        filter();
        break;
      case 'zoom': {
        const large = root.classList.toggle('pt-large');
        b.setAttribute('aria-pressed', String(large));
        b.textContent = large ? 'Fit' : 'Enlarge';
        break;
      }
    }
  };

  // Desktop drags also carry plain text so symbols work in ordinary text fields.
  const target = destination?.target ?? find('.pt-builder');
  function drop(symbol: string, event: DragEvent | PointerEvent) {
    if (!destination) return add(symbol);
    select(bySymbol.get(symbol)!);
    destination.insert(symbol, event);
  }
  function finish() {
    target.classList.remove('pt-over');
    root.classList.remove('pt-dragging');
  }
  root.ondragstart = ev => {
    const cell = (ev.target as Element).closest<HTMLElement>('.pt-cell');
    if (!cell || !ev.dataTransfer) return;
    const symbol = cell.dataset.symbol!;
    ev.dataTransfer.effectAllowed = 'copy';
    ev.dataTransfer.setData('text/plain', symbol);
    ev.dataTransfer.setData('application/x-stemina-element', symbol);
    root.classList.add('pt-dragging');
  };
  root.ondragend = finish;
  target.ondragover = ev => {
    if (!ev.dataTransfer?.types.includes('application/x-stemina-element')) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'copy';
    target.classList.add('pt-over');
  };
  target.ondragleave = () => target.classList.remove('pt-over');
  target.ondrop = ev => {
    const value = ev.dataTransfer?.getData('application/x-stemina-element');
    if (!value || !bySymbol.has(value)) return;
    ev.preventDefault();
    drop(value, ev);
    finish();
  };

  // Touch screens don't consistently fire HTML drag events. Keep taps as selection.
  root.onpointerdown = ev => {
    const cell = (ev.target as Element).closest<HTMLElement>('.pt-cell');
    if (!cell || ev.pointerType === 'mouse' || !ev.isPrimary) return;
    cell.setPointerCapture(ev.pointerId);
    const ghost = document.createElement('span');
    ghost.className = 'pt-ghost ' + familyClass(bySymbol.get(cell.dataset.symbol!)!);
    ghost.textContent = cell.dataset.symbol!;
    const over = (e: PointerEvent) => target.contains(document.elementFromPoint(e.clientX, e.clientY));
    cell.onpointermove = e => {
      if (!ghost.isConnected && Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 7) return;
      if (!ghost.isConnected) {
        (root.closest('dialog') ?? document.body).append(ghost);
        root.classList.add('pt-dragging');
      }
      ghost.style.left = e.clientX + 'px';
      ghost.style.top = e.clientY + 'px';
      target.classList.toggle('pt-over', over(e));
    };
    cell.onpointerup = cell.onpointercancel = e => {
      if (ghost.isConnected && e.type === 'pointerup' && over(e)) drop(cell.dataset.symbol!, e);
      ghost.remove();
      finish();
      cell.onpointermove = cell.onpointerup = cell.onpointercancel = null;
    };
  };
  return () => {
    target.ondragover = target.ondragleave = target.ondrop = null;
    finish();
  };
}
