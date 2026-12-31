// Usage tracking for Classes (page views, clicks, dwell, JS errors, key actions) -> POST /api/events. Built to
// public/track.js by `pnpm build:markdown`. The tracker is packages/shared/src/tracker.ts; the server keeps only the events and
// props registered in apps/classes-server/events-core.mjs. Classes shows names of students on its buttons, so a control's
// text is never used as its label: only data-action names (the part before ":") and ids are.
import { createTracker } from "../../../packages/shared/src/tracker.ts";

const tracker = createTracker({
  app: "classes",
  labelAttrs: ["data-action", "id"],
  // Only #/ routes identify screens. Sign-in fragments can contain notices or credentials.
  getPath: (loc) => {
    const hash = String(loc.hash || "");
    if (!hash || hash === "#/") return loc.pathname;
    const screen = /^#\/([a-z][a-z-]{0,39})(?:[/?]|$)/.exec(hash);
    return screen ? "/" + screen[1] : null;
  },
});
window.track = tracker.track;
tracker.start();
