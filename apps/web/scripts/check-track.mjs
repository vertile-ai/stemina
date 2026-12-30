// Every control a learner can click must carry a name for click tracking (packages/shared/src/tracker.ts), or the click is
// only counted, never recorded. The tracker reads nothing but `data-track` (and a link's destination): an aria-label,
// title or the visible text is never a name, because those hold people's names and answers. This lints the React source:
//   candidates   <button>, <Button>, <BigButton>; any element or component with onClick, onPointerDown, onMouseDown or
//                onTouchStart (the up/end events too), except a link (<a href>, <Link>, <NavLink>, <ButtonLink> are named
//                by where they go); an element with an interactive role, including role={expression}.
//   named by     data-track="area.action" (not empty; "off" is allowed on purpose), a `track="..."` prop on a component
//                that declares a `track` prop (found by reading the source, not a list), a spread ({...rest}) of the
//                component's own props onto a DOM element or a button component (its callers are checked instead), or
//                sitting inside an element with data-track-ignore.
//   also         an empty data-track, `track` on a component that has no such prop, and a component that declares `track`
//                but never passes it into a data-track, are errors.
//   node scripts/check-track.mjs          fails (exit 1) on any problem
//   node scripts/check-track.mjs --list   prints them and exits 0
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ALWAYS = new Set(['button', 'Button', 'BigButton']);
const CLICK_HANDLERS = ['onClick', 'onPointerDown', 'onPointerUp', 'onMouseDown', 'onMouseUp', 'onTouchStart', 'onTouchEnd'];
const LINKS = new Set(['a', 'Link', 'NavLink', 'ButtonLink']);
const ROLES = new Set(['radio', 'tab', 'checkbox', 'switch', 'menuitem', 'option', 'button', 'link']);

const parse = (text, file) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const attrName = (a, source) => (ts.isJsxAttribute(a) ? a.name.getText(source) : null);

/** Names of the components whose props include `track` (a destructured parameter `{ track, ... }`). */
export function trackComponents(sources) {
  const found = new Set();
  for (const { text, file } of sources) {
    const source = parse(text, file);
    const visit = (node) => {
      if (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
        const first = node.parameters[0]?.name;
        if (first && ts.isObjectBindingPattern(first) && first.elements.some((e) => (e.propertyName ?? e.name).getText(source) === 'track')) {
          const owner = ts.isFunctionDeclaration(node) ? node.name?.text : ts.isVariableDeclaration(node.parent) ? node.parent.name.getText(source) : undefined;
          if (owner) found.add(owner);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/** The problems in one source file, as `file:line message`. */
export function lintSource(text, file, withTrack = new Set()) {
  const source = parse(text, file);
  const problems = [];
  const report = (node, msg) => problems.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1} ${msg}`);

  const enclosingFn = (node) => { for (let n = node.parent; n; n = n.parent) if (ts.isFunctionLike(n)) return n; return null; };
  // `{...rest}` / `{...props}` where the name is a parameter of the enclosing component: the name arrives from the caller.
  const spreadsOwnProps = (spread) => {
    const fn = enclosingFn(spread);
    if (!fn || !ts.isIdentifier(spread.expression)) return false;
    const id = spread.expression.text;
    return fn.parameters.some((p) => (ts.isIdentifier(p.name) && p.name.text === id) || (ts.isObjectBindingPattern(p.name) && p.name.elements.some((e) => e.dotDotDotToken && e.name.getText(source) === id)));
  };

  // A component that declares a `track` prop must pass it on: a data-track in its body that uses it.
  const declaresTrack = (fn) => {
    const first = fn.parameters?.[0]?.name;
    return first && ts.isObjectBindingPattern(first) && first.elements.some((e) => (e.propertyName ?? e.name).getText(source) === 'track');
  };
  const forwardsTrack = (fn) => {
    let found = false;
    const walk = (n) => {
      if (ts.isJsxAttribute(n) && n.name.getText(source) === 'data-track' && n.initializer && /\btrack\b/.test(n.initializer.getText(source))) found = true;
      if (!found) ts.forEachChild(n, walk);
    };
    if (fn.body) walk(fn.body);
    return found;
  };
  const checkDeclarations = (node) => {
    if ((ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && declaresTrack(node) && !forwardsTrack(node)) {
      report(node, 'a component declares a track prop but never passes it to a data-track');
    }
    ts.forEachChild(node, checkDeclarations);
  };
  checkDeclarations(source);

  const check = (node, ignored) => {
    const tag = node.tagName.getText(source);
    const attrs = node.attributes.properties;
    const get = (n) => attrs.find((a) => attrName(a, source) === n);
    const dom = tag === tag.toLowerCase();
    const dataTrack = get('data-track');
    const trackProp = get('track');
    const isEmpty = (a) => a && (!a.initializer || (ts.isStringLiteral(a.initializer) && !a.initializer.text.trim()) ||
      (ts.isJsxExpression(a.initializer) && a.initializer.expression && ts.isStringLiteralLike(a.initializer.expression) && !a.initializer.expression.text.trim()));
    if (isEmpty(dataTrack)) report(node, `<${tag}> has an empty data-track`);
    if (trackProp && !withTrack.has(tag)) report(node, `<${tag}> gets a track prop but does not declare one: use data-track or add the prop`);
    if (ignored) return;
    const role = get('role');
    const roleInit = role?.initializer;
    const roleText = roleInit && ts.isStringLiteral(roleInit) ? roleInit.text : roleInit && ts.isJsxExpression(roleInit) && roleInit.expression && ts.isStringLiteralLike(roleInit.expression) ? roleInit.expression.text : null;
    // role={expression}: a candidate when it can be an interactive role, or when its value cannot be read at all.
    // The values an expression can produce (the branches of ?: and ||, && ?? operands), or null when one cannot be read.
    const values = (e) => {
      if (ts.isParenthesizedExpression(e)) return values(e.expression);
      if (ts.isStringLiteralLike(e)) return [e.text];
      if (ts.isConditionalExpression(e)) { const [x, y] = [values(e.whenTrue), values(e.whenFalse)]; return x && y ? [...x, ...y] : null; }
      if (ts.isBinaryExpression(e) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(e.operatorToken.kind)) { const [x, y] = [values(e.left), values(e.right)]; return x && y ? [...x, ...y] : null; }
      if (e.kind === ts.SyntaxKind.UndefinedKeyword || (ts.isIdentifier(e) && e.text === 'undefined') || e.kind === ts.SyntaxKind.NullKeyword || e.kind === ts.SyntaxKind.FalseKeyword) return [];
      return null;
    };
    const roleValues = roleText == null && roleInit && ts.isJsxExpression(roleInit) && roleInit.expression ? values(roleInit.expression) : [];
    // role={expression}: a candidate when it can be an interactive role, or when its value cannot be read at all.
    const dynamicRole = Boolean(role) && roleText == null && (roleValues == null || roleValues.some((r) => ROLES.has(r)));
    const link = LINKS.has(tag) && !(tag === 'a' && !get('href'));
    const handler = CLICK_HANDLERS.find((h) => get(h));
    const candidate = ALWAYS.has(tag) || (Boolean(handler) && !link) || (dom && !link && (dynamicRole || ROLES.has(roleText ?? '')));
    if (!candidate) return;
    const named = (dataTrack && !isEmpty(dataTrack)) || (trackProp && withTrack.has(tag) && !isEmpty(trackProp)) ||
      ((dom || ALWAYS.has(tag)) && attrs.some((a) => ts.isJsxSpreadAttribute(a) && spreadsOwnProps(a)));
    if (!named) report(node, `<${tag}${roleText ? ` role="${roleText}"` : dynamicRole ? ' role={…}' : ''}${handler ? ` ${handler}` : ''}> has no data-track (an aria-label is not a name)`);
  };

  const visit = (node, ignored) => {
    if (ts.isJsxElement(node)) {
      const opening = node.openingElement;
      check(opening, ignored);
      // data-track-ignore hides everything inside the element, not just the element: children are siblings of the opening tag in the AST.
      const inside = ignored || opening.attributes.properties.some((a) => attrName(a, source) === 'data-track-ignore');
      ts.forEachChild(opening, (c) => visit(c, ignored));
      for (const c of node.children) visit(c, inside);
      return;
    }
    if (ts.isJsxSelfClosingElement(node)) check(node, ignored);
    ts.forEachChild(node, (c) => visit(c, ignored));
  };
  visit(source, false);
  return problems;
}

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'dev') walk(p, out); } else if (p.endsWith('.tsx')) out.push(p);
  }
  return out;
};

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const root = resolve(import.meta.dirname, '../src');
  const sources = walk(root).map((p) => ({ file: relative(resolve(root, '..'), p), text: readFileSync(p, 'utf8') }));
  const withTrack = trackComponents(sources);
  const problems = sources.flatMap((s) => lintSource(s.text, s.file, withTrack));
  if (problems.length) {
    console.log(`${problems.length} tracking problem(s) (every clickable control needs data-track="area.action"):`);
    for (const p of problems) console.log('  ' + p);
  } else console.log('check-track: every clickable element is named');
  process.exit(problems.length && !process.argv.includes('--list') ? 1 : 0);
}
