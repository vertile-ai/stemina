// Usage tracking for Classes (page views, clicks, dwell, JS errors, key actions) -> POST /api/events. Built to
// public/track.js by `pnpm build:markdown`. The tracker is packages/shared/src/tracker.ts; the server keeps only the events and
// props registered in apps/classes-server/events-core.mjs. Classes shows names of students on its buttons, so a control's
// text is never used as its label: only data-action names (the part before ":"), ids and aria-labels are.
import { createTracker } from "../../../packages/shared/src/tracker.ts";

const tracker = createTracker({
  app: "classes",
  labelAttrs: ["data-action", "id"],
  // The route is the screen name from the hash (`#/students/abc` -> `/students`). A page opened with a private link
  // (`#key=...`, `#invite=...`) holds a credential in its address: nothing is reported for it.
  getPath: (loc) => {
    const hash = String(loc.hash || "");
    if (/^#(?:key|invite)=/.test(hash)) return null;
    const screen = hash.replace(/^#\/?/, "").split("/")[0];
    return screen ? "/" + screen.slice(0, 40) : loc.pathname === "/" ? "/" : String(loc.pathname);
  },
});
window.track = tracker.track;
tracker.start();
