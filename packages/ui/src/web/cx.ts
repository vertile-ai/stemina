// Join class names, skipping falsy ones, and let a later utility replace an earlier one of the same kind (same
// variants, same CSS property), like tailwind-merge does for our token scale. Without this, `buttonClass('primary',
// 'lg', 'px-5 text-14')` would keep both px-6 and px-5 and the stylesheet order, not the caller, would decide which
// wins. Only the groups below are merged; any other class passes through untouched.

type Group = { key: string; also?: string[] };

const GROUPS: [RegExp, string, string[]?][] = [
  [/^p-/, 'p', ['px', 'py', 'pt', 'pb', 'pl', 'pr']],
  [/^px-/, 'px', ['pl', 'pr']],
  [/^py-/, 'py', ['pt', 'pb']],
  [/^pt-/, 'pt'],
  [/^pb-/, 'pb'],
  [/^pl-/, 'pl'],
  [/^pr-/, 'pr'],
  [/^m-/, 'm', ['mx', 'my', 'mt', 'mb', 'ml', 'mr']],
  [/^mx-/, 'mx', ['ml', 'mr']],
  [/^my-/, 'my', ['mt', 'mb']],
  [/^mt-/, 'mt'],
  [/^mb-/, 'mb'],
  [/^ml-/, 'ml'],
  [/^mr-/, 'mr'],
  [/^min-h-/, 'min-h'],
  [/^max-h-/, 'max-h'],
  [/^h-/, 'h'],
  [/^min-w-/, 'min-w'],
  [/^max-w-/, 'max-w'],
  [/^w-/, 'w'],
  [/^size-/, 'size', ['w', 'h']],
  [/^text-(\d+|\[.*\]|\(length:.*\))$/, 'text-size'],
  [/^text-(left|center|right|justify|start|end)$/, 'text-align'],
  [/^text-(?!(ellipsis|clip|wrap|nowrap|balance|pretty)$)[a-z]/, 'text-color'],
  [/^font-(thin|light|normal|medium|semibold|bold|extrabold|black)$/, 'font-weight'],
  [/^font-(sans|display|icon|mono|serif)$/, 'font-family'],
  [/^leading-/, 'leading'],
  [/^tracking-/, 'tracking'],
  [/^rounded(-(\d+|pill|none|full|\(.*\)))?$/, 'rounded'],
  [/^bg-(?!(clip|origin|repeat|no-repeat|cover|contain|fixed|local|scroll|center|top|bottom|left|right|blend)\b)/, 'bg'],
  [/^shadow(-|$)/, 'shadow'],
  [/^border(-\d+|-\(length:.*\))?$/, 'border-w'],
  [/^border-(?![tblrxy]-|[tblrxy]$|\d|(solid|dashed|dotted|double|none|hidden|collapse|separate)$)[a-z]/, 'border-color'],
  [/^gap-(?![xy]-)/, 'gap', ['gap-x', 'gap-y']],
  [/^gap-x-/, 'gap-x'],
  [/^gap-y-/, 'gap-y'],
  [/^(block|inline|inline-block|flex|inline-flex|grid|inline-grid|hidden|contents)$/, 'display'],
  [/^justify-/, 'justify'],
  [/^items-/, 'items'],
  [/^self-/, 'self'],
  [/^flex-(row|col)(-reverse)?$/, 'flex-dir'],
  [/^flex-(\d|\[|auto|none|initial)/, 'flex'],
  [/^(static|fixed|absolute|relative|sticky)$/, 'position'],
  [/^opacity-/, 'opacity'],
  [/^z-/, 'z'],
];

function group(cls: string): Group | null {
  const i = cls.lastIndexOf(':');
  const variant = cls.slice(0, i + 1);
  const base = cls.slice(i + 1).replace(/^!/, '').replace(/^-/, '');
  for (const [re, key, also] of GROUPS) if (re.test(base)) return { key: variant + key, also: also?.map((a) => variant + a) };
  return null;
}

export const cx = (...xs: (string | false | null | undefined)[]) => {
  const tokens = xs.filter(Boolean).join(' ').split(/\s+/).filter(Boolean);
  const keep: string[] = [];
  const seen = new Set<string>();
  // Walk from the end: the first class seen for a group wins, earlier ones of that group (and of the groups it
  // covers, e.g. p- covers px-) are dropped.
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    const g = group(t);
    if (!g) {
      keep.push(t);
      continue;
    }
    if (seen.has(g.key)) continue;
    seen.add(g.key);
    g.also?.forEach((a) => seen.add(a));
    keep.push(t);
  }
  return keep.reverse().join(' ');
};
