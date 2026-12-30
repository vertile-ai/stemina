import AgenticReact from '@agentic-react/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Ports come from the environment so parallel worktrees can run side by side (docs/build-plan.md):
// WEB_PORT (default 5173) for this dev server, SERVER_PORT (default 3100) for the API it proxies.
const webPort = Number(process.env.WEB_PORT ?? 5173);
const serverPort = Number(process.env.SERVER_PORT ?? 3100);

export default defineConfig({
  // AgenticReact adds the dev-only toolbox and MCP endpoint (/mcp) so coding agents can see and pick UI elements.
  // AGENTIC_REACT=0 leaves it out. Its 0.3.0 wasted-render tracker rewrote live fibers' props (screens rendered as
  // "[Circular Reference]" after a mutation); patches/@agentic-react__core@0.3.0.patch fixes that, so this is an escape hatch.
  plugins: [react(), tailwindcss(), ...(process.env.AGENTIC_REACT === '0' ? [] : [AgenticReact()])],
  // The dev app reaches the server from its own origin so the session cookie works.
  server: { port: webPort, strictPort: true, proxy: { '/api': `http://localhost:${serverPort}` } },
  preview: { port: webPort, strictPort: true, proxy: { '/api': `http://localhost:${serverPort}` } },
});
