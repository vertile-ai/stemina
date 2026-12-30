// First-party usage tracking for Play (page views, clicks, dwell, JS errors, key actions) -> POST /api/events.
// The tracker itself is packages/shared/src/tracker.ts; what the server keeps is apps/classes-server/events-core.mjs.
// Mark an element's click with `data-track="name"` (a stable name beats a label); `data-track="off"` skips one element
// and `data-track-ignore` hides a whole area (nothing inside it is reported). A control's visible text is not used as its
// label, nor is an aria-label or title: answer options, names and chat are text too. Key actions: track('mina_send', { len }).
import { createTracker } from '@app/shared/tracker';

export const tracker = createTracker({ app: 'play', enabled: import.meta.env.VITE_TRACK !== 'off' });
export const track = tracker.track;
