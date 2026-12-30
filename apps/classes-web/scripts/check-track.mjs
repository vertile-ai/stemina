// Click tracking in Classes (src/track.js, packages/shared/src/tracker.ts) names a control by `data-track`, `data-action`
// (the part before ":") or `id`. An aria-label, title or the text is never used: they hold student and family names.
// A control with none of the three is only counted, never recorded. This lints the hand-written browser code in public/
// (.js and .html):
//   - every <button>, <summary>, <a> without href, and any element with an interactive role (button, tab, menuitem,
//     checkbox, switch, radio, option, link) in a template string or an HTML file carries data-track, data-action or id;
//   - every document.createElement("button" | "summary") sets dataset.track / dataset.action / id within the next lines;
//   - iconButton() names itself (its `action`, `track`, or icon), so its own <button> template is what is checked.
// It runs in `pnpm --filter classes-web build:markdown` (so a Vercel build fails on it), in `check:track` and in
// `pnpm classes:test`.
//   node scripts/check-track.mjs          exit 1 on any problem
//   node scripts/check-track.mjs --list   prints them, exit 0
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAMES = /(?<![-\w])(data-track|data-action|id)\s*=/;

/** The end index of the tag that starts at `i` (a "<"), skipping `${...}` expressions and quoted values. */
function tagEnd(src, i) {
  let depth = 0;
  for (let k = i; k < src.length; k++) {
    const c = src[k];
    if (c === '$' && src[k + 1] === '{') { depth++; k++; continue; }
    if (depth > 0) { if (c === '{') depth++; else if (c === '}') depth--; continue; }
    if (c === '>') return k;
  }
  return -1;
}

function callEnd(src, open) {
  let depth = 0, quote = '';
  for (let k = open; k < src.length; k++) {
    const c = src[k];
    if (quote) { if (c === '\\') k++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return k;
  }
  return src.length;
}

const ROLES = /\brole\s*=\s*["'](?:button|tab|menuitem|checkbox|switch|radio|option|link)["']/;

export function lintSource(src, file) {
  const problems = [];
  const lineOf = (i) => src.slice(0, i).split("\n").length;
  for (const m of src.matchAll(/<([a-zA-Z][\w-]*)\b/g)) {
    if (/["']/.test(src[m.index - 1] ?? "")) continue; // the text "<button" inside a string, not a tag
    const tagName = m[1].toLowerCase();
    const end = tagEnd(src, m.index);
    if (end < 0) continue;
    const tag = src.slice(m.index, end + 1);
    const control = tagName === "button" || tagName === "summary" || (tagName === "a" && !/(?<![-\w])href\s*=/.test(tag)) || ROLES.test(tag);
    if (control && !NAMES.test(tag)) problems.push(`${file}:${lineOf(m.index)} <${tagName}> has no data-track, data-action or id`);
  }
  for (const m of src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*document\.createElement\(\s*["'](button|summary)["']\s*\)/g)) {
    const after = src.slice(m.index, m.index + 700).split("\n").slice(0, 12).join("\n");
    const v = m[1];
    if (!new RegExp(`${v}\\.(dataset\\.(track|action)|id)\\s*=|${v}\\.setAttribute\\(\\s*["'](data-track|data-action|id)["']`).test(after)) problems.push(`${file}:${lineOf(m.index)} createElement("${m[2]}") ${v} is never given a data-track`);
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const dir = resolve(import.meta.dirname, '../public');
  // Hand-written files only: the rest of public/ is bundled or vendored output.
  const files = readdirSync(dir).filter((f) => /\.(js|html)$/.test(f) && !["track.js", "markdown.js", "worksheet.js", "periodic-table.js"].includes(f));
  const problems = files.flatMap((f) => lintSource(readFileSync(join(dir, f), 'utf8'), `public/${f}`));
  if (problems.length) { console.log(`${problems.length} Classes control(s) without a tracking name:`); for (const p of problems) console.log('  ' + p); }
  else console.log('check-track (classes): every button is named');
  process.exit(problems.length && !process.argv.includes('--list') ? 1 : 0);
}
