import { Marked } from "marked";
import markedKatex from "marked-katex-extension";
import "katex/contrib/mhchem";
// The editor uses the same KaTeX build (including chemistry) as the saved lesson.
export { render as renderFormula } from "katex";

const ATTRIBUTE_ESCAPE = /[&<>"']/g;
const escapeAttribute = (value) =>
  String(value ?? "").replace(
    ATTRIBUTE_ESCAPE,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );

const textEscape = (value) =>
  String(value ?? "").replace(/[&<>]/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character],
  );

/** Keep links useful while blocking javascript:, data:, file:, and protocol-relative URLs. */
function safeLink(value) {
  const href = String(value ?? "").trim();
  if (!href || href.includes("\\") || href.startsWith("//")) return null;
  if (/^(?:javascript|data|file|vbscript):/i.test(href)) return null;
  if (/^(?:https?:|mailto:)/i.test(href)) return href;
  if (href.startsWith("/") || href.startsWith("./") || href.startsWith("../") || href.startsWith("#")) return href;
  return null;
}

/**
 * Images are deliberately narrower than links. A class document may only load an image through the same-origin
 * authorized file endpoint supplied by the caller. With no base URL, the image is represented by its alt text.
 */
function safeImage(value, baseFileUrl) {
  const href = String(value ?? "").trim();
  if (/^\/api\/gamsat-figures\/[a-f0-9]{64}\.(?:png|svg)$/.test(href)) return href;
  if (/^\/bank-figures\/[a-z0-9-]+\.(?:svg|png|jpg)$/.test(href)) return href;
  if (!href || href.includes("\\") || href.startsWith("/") || href.startsWith("#") || href.startsWith("?") || /[?#]/.test(href)) return null;
  if (/^(?:https?:|data|blob|javascript|file):/i.test(href) || href.startsWith("//")) return null;
  if (!baseFileUrl) return null;
  try {
    const base = new URL(baseFileUrl, window.location.origin);
    if (base.origin !== window.location.origin || !/^\/api\/(?:classes|library)\/[^/]+\/files\/[^/]+$/.test(base.pathname)) return null;
    return `${base.origin}${base.pathname}/asset?src=${encodeURIComponent(href)}`;
  } catch {
    return null;
  }
}

function normalizeMath(source) {
  // Keep fenced code samples unchanged while accepting the LaTeX delimiters used by the SACE notes.
  return source
    .split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g)
    .map((part, index) =>
      index % 2
        ? part
        : part
            .replace(/\\\[([\s\S]*?)\\\]/g, (_, formula) => `\n$$\n${formula.trim()}\n$$\n`)
            .replace(/\\\(([\s\S]*?)\\\)/g, (_, formula) => `$${formula.trim()}$`),
    )
    .join("");
}

function makeRenderer(baseFileUrl) {
  function renderNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return textEscape(node.textContent);
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.localName;
    if (["style", "script", "iframe", "object", "template", "svg", "math"].includes(tag)) return "";
    if (tag === "br") return "<br>";
    if (tag === "img") {
      const alt = escapeAttribute(node.getAttribute("alt") ?? "Image");
      const target = safeImage(node.getAttribute("src"), baseFileUrl);
      return target
        ? `<img src="${escapeAttribute(target)}" alt="${alt}" loading="lazy" decoding="async">`
        : `<span class="md-blocked-media">[Image: ${alt}]</span>`;
    }
    const content = Array.from(node.childNodes, renderNode).join("");
    if (["sub", "sup", "b", "strong", "i", "em", "p", "blockquote", "cite"].includes(tag)) return `<${tag}>${content}</${tag}>`;
    if (tag === "div" && content.trim()) return `<div>${content}</div>`;
    return content;
  }
  return {
    html({ text }) {
      // Marked emits individual inline tags as well as whole HTML blocks.
      const single = /^\s*<(\/?)(sub|sup|b|strong|i|em|br|cite|blockquote)\s*\/?>(?:\s*)$/i.exec(text);
      if (single) return `<${single[1]}${single[2].toLowerCase()}>`;
      const template = document.createElement("template");
      template.innerHTML = text;
      return Array.from(template.content.childNodes, renderNode).join("");
    },
    link({ href, title, tokens }) {
      const target = safeLink(href);
      const label = this.parser.parseInline(tokens);
      if (!target) return label;
      const titleAttribute = title ? ` title="${escapeAttribute(title)}"` : "";
      const external = /^(?:https?:|mailto:)/i.test(target);
      return `<a href="${escapeAttribute(target)}"${titleAttribute}${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
    },
    image({ href, title, text }) {
      const target = safeImage(href, baseFileUrl);
      const alt = escapeAttribute(text);
      if (!target) return `<span class="md-blocked-media">[Image: ${alt}]</span>`;
      const titleAttribute = title ? ` title="${escapeAttribute(title)}"` : "";
      return `<img src="${escapeAttribute(target)}" alt="${alt}" loading="lazy" decoding="async"${titleAttribute}>`;
    },
  };
}

/**
 * Render a class note or question prompt into a detached DOM node.
 * The caller appends the returned node where it belongs and may set `baseFileUrl` to its authorized file prefix.
 */
export async function renderMarkdown(text, baseFileUrl) {
  const container = document.createElement("div");
  container.className = "markdown-body";
  const markdown = new Marked({
    gfm: true,
    breaks: false,
    renderer: makeRenderer(baseFileUrl),
  }).use(
    markedKatex({
      // A malformed formula should remain readable text. It must never prevent a class from opening.
      throwOnError: false,
      nonStandard: true,
      strict: "ignore",
    }),
  );
  const html = markdown.parse(normalizeMath(String(text ?? "")));
  container.innerHTML = html;
  return container;
}

export { safeImage, safeLink };
