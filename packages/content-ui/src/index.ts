// Renderers for course content (packages/content): Markdown + KaTeX text, <Sym> notation and data figures. Shared by
// the app (apps/web, re-exported from its src/ui) and the public library (apps/landing /learn). Class names are theme
// tokens (text-ink, stroke-brand-ink …) that each app's theme.css defines; both apps @source this folder.
export * from './Figure';
export * from './Rich';
export * from './Sym';
