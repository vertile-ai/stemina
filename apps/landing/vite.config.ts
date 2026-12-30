import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { LessonDef, QuestionSet } from '@app/content';
import { register } from 'tsx/esm/api';
import { defineConfig, type Plugin } from 'vite';

// One tsx loader for the whole build. tsImport() registers a fresh loader on every call, and with one call per lesson and
// question file those loaders chain until a later transform overflows the stack (seen in CI on katex.min.css).
let tsx: { import: (specifier: string, parentURL: string) => Promise<unknown> } | undefined;
const tsImport = (file: string, parent: string) => (tsx ??= register({ namespace: 'landing-build' })).import(file, parent);

// The landing site (stemina.guru) is static: its data is the JSON in src/data, built by scripts/data.

// The /tools/topics pages import question files with `?practice` (src/learn/content.ts). This runs the file at build time and
// emits only its non-Arena questions as data, so ranked Arena questions (and the `compute` checks) never reach a
// visitor's browser.
function practiceQuestions(): Plugin {
  const SUFFIX = '?practice';
  return {
    name: 'practice-questions',
    async load(id) {
      if (!id.endsWith(SUFFIX)) return;
      const file = id.slice(0, -SUFFIX.length);
      const set = ((await tsImport(file, import.meta.url)) as { default: QuestionSet }).default;
      const questions = set.questions.filter((q) => !q.arena).map(({ compute: _, ...q }) => q);
      return `export default ${JSON.stringify({ concept: set.concept, questions })};`;
    },
  };
}

// The library and topic pages import lesson files with `?head` (src/learn/content.ts) to list every lesson without
// bundling lesson bodies: this emits only the fields those lists show.
function lessonHeads(): Plugin {
  const SUFFIX = '?head';
  return {
    name: 'lesson-heads',
    async load(id) {
      if (!id.endsWith(SUFFIX)) return;
      const file = id.slice(0, -SUFFIX.length);
      const { slug, concept, title, minutes, summary } = ((await tsImport(file, import.meta.url)) as { default: LessonDef }).default;
      return `export default ${JSON.stringify({ slug, concept, title, minutes, summary })};`;
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss(), practiceQuestions(), lessonHeads()],
  server: {
    port: 5174, strictPort: true,
    proxy: { '^/api/(skins|enrolment)$': `http://127.0.0.1:${process.env.SERVER_PORT ?? 3100}` },
  },
  // The server build (src/entry-server.tsx, run by scripts/prerender.ts) bundles the workspace packages and the CSS that
  // pages import, which Node cannot load on its own; public/ is already in dist. marked-katex-extension is bundled with
  // katex so both use one katex instance: left external, it loads its own copy, which lacks the mhchem macros that
  // content-ui's Rich.tsx registers, and every \ce{…} prerenders as an error.
  ssr: { noExternal: [/^@app\//, /^@fontsource/, 'katex', 'marked-katex-extension'] },
  build: isSsrBuild ? { copyPublicDir: false } : {},
}));
