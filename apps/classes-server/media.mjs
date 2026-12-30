import { marked } from "marked";
import { posix } from "node:path";

const imageTypes = new Map(
  Object.entries({
    ".gif": "image/gif",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
  }),
);

/** A published handout includes the local figures it embeds, within its dated lesson folder. */
export function embeddedImage(source, reference, markdown, files) {
  if (
    !source ||
    !reference ||
    /[\\?#\u0000]/.test(reference) ||
    /^(?:\/|[a-z][\w+.-]*:)/i.test(reference)
  )
    return null;
  const parts = source.split("/");
  if (parts[2] !== "classes" || !/^\d{4}-\d{2}-\d{2}(?:-|$)/.test(parts[3]))
    return null;
  try {
    const name = decodeURIComponent(reference);
    if (
      posix.isAbsolute(name) ||
      /[\\\u0000]/.test(name) ||
      name.split("/").some((x) => x.startsWith(".") && x !== "." && x !== "..")
    )
      return null;
    const target = posix.normalize(posix.join(posix.dirname(source), name));
    if (!target.startsWith(parts.slice(0, 4).join("/") + "/")) return null;
    const file = files.find(item => item.path === target);
    const type = imageTypes.get(posix.extname(target).toLowerCase());
    if (!file || !type) return null;
    const tokens = marked.lexer(markdown);
    let found = false;
    marked.walkTokens(tokens, (token) => {
      if (token.type === "image" && token.href === reference) found = true;
      if (token.type !== "html") return;
      for (const match of token.text.matchAll(
        /<img\b[^>]*?\s+src\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi,
      )) {
        if ((match[1] ?? match[2]) === reference) found = true;
      }
    });
    return found ? { type, source: target, shareable: file.shareable } : null;
  } catch {
    return null;
  }
}
