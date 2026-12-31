// A small first-party tracker for the browser (Play's React app and Classes' vanilla JS app share it).
// It reports page views, route changes, clicks, dwell time, API timings, JS errors and key actions to POST /api/events
// (apps/classes-server/events-core.mjs says what the server keeps). No third party, no DOM replay, no typed text:
//  - a click reports the element's registered name (`data-track`, chosen by us) and, for a link, where it goes (path only);
//    it never reads an aria-label, title or visible text (those hold names, answers and chat), and never the value of a field;
//  - a click that has no registered name and is not a link is not a row: it is only counted, and the count goes out as
//    `other` on that page's page_leave, so engagement is still visible without rows that say nothing;
//  - anything inside `data-track-ignore` is invisible to it, and `data-track="off"` skips one element;
//  - events wait in memory, go out in batches on a timer and at tab hide / page close (sendBeacon, else fetch keepalive),
//    back off on failure, are dropped when the queue is full, and nothing here can throw into the page or delay it.
// The server decides who the person is, what time it is and which events are allowed; nothing here is trusted.

export interface TrackerEnv {
  win: any;
  doc: any;
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  fetch?: (url: string, init: any) => Promise<{ status: number; headers?: { get(name: string): string | null } }>;
  sendBeacon?: (url: string, data: any) => boolean;
  storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void };
  random: () => string;
}

export interface TrackerOptions {
  app: 'play' | 'classes';
  endpoint?: string;
  /** The current route, without query or secrets; null skips the event (a page whose address holds a credential). */
  getPath?: (loc: any) => string | null;
  /** Developer-chosen attributes that name a control when it has no `data-track`, e.g. `data-action` (the part before ":") or `id`. Never aria-label, title or text. */
  labelAttrs?: string[];
  flushMs?: number;
  maxQueue?: number;
  maxBatch?: number;
  idleMs?: number;
  maxBackoffMs?: number;
  enabled?: boolean;
  env?: Partial<TrackerEnv>;
}

export interface Tracker {
  start(): void;
  stop(): void;
  /** An explicit key action. `name` must be a registered event on the server; props are shaped there. */
  track(name: string, props?: Record<string, string | number | boolean | undefined>): void;
  pageView(path?: string | null, via?: string): void;
  flush(unload?: boolean): void;
  visitId(): string;
  /** For tests and the debug panel. */
  state(): { queued: number; dropped: number; backoffMs: number; path: string | null; sent: number };
}

type Ev = { n: string; t: number; p: string | null; s: number; props: Record<string, unknown> };

const INTERACTIVE = new Set(['a', 'button', 'summary', 'select', 'input', 'textarea', 'label']);
const ROLES = new Set(['button', 'link', 'tab', 'menuitem', 'checkbox', 'switch', 'radio', 'option', 'combobox']);
const FIELD = new Set(['input', 'textarea', 'select']);
const BUTTONISH = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'image']);
const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);

const attr = (el: any, name: string): string | null => {
  try { return el?.getAttribute?.(name) ?? null; } catch { return null; }
};
const closest = (el: any, sel: string): any => {
  try { return el?.closest?.(sel) ?? null; } catch { return null; }
};

// One lookup finds the control a click belongs to, however deep the click target is inside it.
const CONTROL = [...INTERACTIVE, '[data-track]', '[contenteditable]', ...[...ROLES].map((r) => `[role="${r}"]`)].join(',');

/** What a click on `target` reports, or null when it should not be reported. Exported for tests. */
export function describeClick(target: any, opts: { labelAttrs?: string[]; origin?: string } = {}): Record<string, unknown> | null {
  if (!target || typeof target !== 'object') return null;
  if (closest(target, '[data-track-ignore]')) return null;
  const el = closest(target, CONTROL);
  if (!el) return null;
  const track = attr(el, 'data-track');
  if (track === 'off') return null;
  const tag = String(el.tagName ?? '').toLowerCase();
  const type = (attr(el, 'type') ?? '').toLowerCase();
  const field = FIELD.has(tag) && !(tag === 'input' && BUTTONISH.has(type)) || attr(el, 'contenteditable') === 'true' || attr(el, 'contenteditable') === '';
  const role = attr(el, 'role') ?? (tag === 'a' ? 'link' : tag === 'input' ? `input:${type || 'text'}` : tag);
  let label = '';
  for (const a of opts.labelAttrs ?? []) {
    const v = attr(el, a);
    // `data-action="child:abc123"`: the name before the colon identifies the control, what follows is an id.
    if (v) { label = a.startsWith('data-') ? v.split(':')[0] : v; break; }
  }
  const out: Record<string, unknown> = { tag, role: clip(role, 30), kind: field ? 'field' : 'control' };
  if (track) out.track = clip(track, 60);
  if (label && !field) out.label = clip(label, 60);
  const href = tag === 'a' ? attr(el, 'href') : null;
  if (href?.startsWith('#')) {
    const screen = /^#\/([a-z][a-z-]{0,39})(?:[/?]|$)/.exec(href);
    if (screen) out.to = '#/' + screen[1];
  } else if (href) {
    try {
      const u = new URL(href, opts.origin ?? 'http://local.invalid');
      out.to = !opts.origin || u.origin === opts.origin ? u.pathname : u.host;
    } catch { /* not a URL */ }
  }
  return out;
}

const defaultEnv = (): TrackerEnv => {
  const g: any = globalThis;
  let storage: TrackerEnv['storage'];
  try { storage = g.sessionStorage; storage?.getItem('x'); } catch { storage = undefined; }
  return {
    win: g,
    doc: g.document,
    now: () => Date.now(),
    setTimeout: (fn, ms) => g.setTimeout(fn, ms),
    clearTimeout: (id) => g.clearTimeout(id as number),
    fetch: g.fetch?.bind(g),
    sendBeacon: g.navigator?.sendBeacon?.bind(g.navigator),
    storage,
    random: () => {
      const a = new Uint8Array(12);
      g.crypto?.getRandomValues?.(a);
      return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20) || Math.random().toString(36).slice(2, 22);
    },
  };
};

export function createTracker(options: TrackerOptions): Tracker {
  const env: TrackerEnv = { ...defaultEnv(), ...options.env };
  const { win, doc } = env;
  const endpoint = options.endpoint ?? '/api/events';
  const flushMs = options.flushMs ?? 5000;
  const maxQueue = options.maxQueue ?? 200;
  const maxBatch = options.maxBatch ?? 50;
  const idleMs = options.idleMs ?? 30 * 60_000;
  const maxBackoff = options.maxBackoffMs ?? 5 * 60_000;
  const getPath = options.getPath ?? ((loc: any) => (typeof loc?.pathname === 'string' ? loc.pathname : null));
  const dnt = win?.navigator?.doNotTrack === '1' || win?.navigator?.globalPrivacyControl === true;
  const enabled = options.enabled !== false && !dnt;

  let queue: Ev[] = [];
  let dropped = 0;
  let sent = 0;
  let backoff = 0;
  let timer: unknown = null;
  let inflight = false;
  let running = false;
  let vid = '';
  let seq = 0;
  let lastAt = 0;
  let path: string | null = null;
  let pageStart = 0;
  let activeMs = 0;
  let visibleSince = 0;
  let errorsThisVisit = 0;
  const seenErrors = new Set<string>();
  const undo: (() => void)[] = [];

  const safe = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => { try { fn(...a); } catch { /* tracking never throws into the page */ } };

  const loadVisit = (): boolean => {
    const now = env.now();
    try {
      const raw = env.storage?.getItem('stemina.visit');
      if (raw) {
        const v = JSON.parse(raw);
        if (typeof v?.id === 'string' && now - v.last < idleMs) { vid = v.id; seq = v.seq ?? 0; lastAt = now; return false; }
      }
    } catch { /* fresh visit */ }
    vid = env.random();
    seq = 0;
    lastAt = now;
    return true;
  };
  const saveVisit = () => { try { env.storage?.setItem('stemina.visit', JSON.stringify({ id: vid, last: lastAt, seq })); } catch { /* private mode */ } };

  const push = (n: string, props: Record<string, unknown> = {}, p: string | null = path) => {
    if (!enabled) return;
    const now = env.now();
    if (!vid || now - lastAt > idleMs) { const fresh = loadVisit(); if (fresh && n !== 'visit_start') visitStart(); }
    lastAt = now;
    if (queue.length >= maxQueue) { dropped++; return; }
    queue.push({ n, t: now, p, s: seq++, props });
    arm(queue.length >= maxBatch ? 0 : flushMs);
  };

  const visitStart = () => {
    const ref = (() => { try { const r = doc?.referrer; return r ? new URL(r).host : ''; } catch { return ''; } })();
    push('visit_start', { referrerHost: ref, w: win?.innerWidth, h: win?.innerHeight, lang: win?.navigator?.language, touch: Boolean(win?.navigator?.maxTouchPoints) });
  };

  const arm = (ms: number) => {
    if (timer != null || !running) return;
    timer = env.setTimeout(() => { timer = null; flush(false); }, Math.max(ms, backoff));
  };

  const take = (): Ev[] => {
    const batch = queue.splice(0, dropped > 0 ? maxBatch - 1 : maxBatch);
    if (dropped > 0) { batch.push({ n: 'dropped', t: env.now(), p: path, s: seq++, props: { count: dropped } }); dropped = 0; }
    return batch;
  };

  const requeue = (batch: Ev[]) => {
    // Failed batch goes back to the front; whatever no longer fits is dropped (oldest first would hide the newest, so newest of the old go).
    const room = Math.max(0, maxQueue - queue.length);
    const keep = batch.slice(0, room);
    dropped += batch.length - keep.length;
    queue = keep.concat(queue);
  };

  const flush = (unload = false) => {
    try {
      if (!enabled || !queue.length && !dropped) return;
      if (inflight && !unload) return;
      saveVisit();
      const batch = take();
      const body = JSON.stringify({ v: 1, vid, events: batch });
      if (unload) {
        // The page is going away: sendBeacon survives it; fetch keepalive is the fallback. No retry afterwards.
        let ok = false;
        try { ok = Boolean(env.sendBeacon?.(endpoint, typeof win?.Blob === 'function' ? new win.Blob([body], { type: 'application/json' }) : body)); } catch { ok = false; }
        if (!ok) void env.fetch?.(endpoint, { method: 'POST', body, keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' } }).catch(() => {});
        sent += batch.length;
        return;
      }
      if (!env.fetch) { sent += batch.length; return; }
      inflight = true;
      void env.fetch(endpoint, { method: 'POST', body, keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' } }).then(
        (res) => {
          inflight = false;
          if (res.status === 429 || res.status >= 500) {
            const wait = Number(res.headers?.get('retry-after')) * 1000;
            backoff = Math.min(maxBackoff, Math.max(wait || 0, backoff ? backoff * 2 : flushMs * 2));
            requeue(batch);
          } else {
            backoff = 0; // accepted, or refused for good (4xx): either way these events are done
            sent += batch.length;
          }
          if (queue.length) arm(backoff || 0);
        },
        () => {
          inflight = false;
          backoff = Math.min(maxBackoff, backoff ? backoff * 2 : flushMs * 2);
          requeue(batch);
          arm(backoff);
        },
      );
    } catch { inflight = false; }
  };

  // ---- page views and dwell

  const currentPath = () => {
    try {
      const loc = win?.location;
      if (/[?#&](?:ask|code|token|key|invite)=/i.test((loc?.search ?? '') + (loc?.hash ?? ''))) return null;
      return getPath(loc);
    } catch { return null; }
  };
  const flushActive = () => {
    const now = env.now();
    if (visibleSince) { activeMs += now - visibleSince; visibleSince = now; }
  };
  let otherClicks = 0; // clicks on this page that had no name (see onClick)
  let labelTarget: unknown = null; // the control a click on a <label> is about to click for the browser (see onClick)
  let labelAt = 0;
  let left = false; // this page view already has its page_leave (pagehide and visibilitychange both fire on close)
  const leave = (via: string) => {
    if (path == null) { otherClicks = 0; return; }
    if (left) return;
    left = true;
    flushActive();
    const now = env.now();
    push('page_leave', { dwellMs: now - pageStart, activeMs, via, other: otherClicks || undefined }, path);
    pageStart = now;
    activeMs = 0;
    otherClicks = 0;
  };
  const pageView = (p?: string | null, via = 'load') => {
    const next = p === undefined ? currentPath() : p;
    if (next === path) return;
    const from = path;
    if (from != null) leave(via);
    otherClicks = 0;
    path = next;
    left = false;
    pageStart = env.now();
    activeMs = 0;
    errorsThisVisit = Math.min(errorsThisVisit, 20);
    if (next != null) push('page_view', { fromPath: from ?? undefined, via }, next);
  };

  // ---- listeners

  const on = (target: any, type: string, fn: (e: any) => void, capture = false) => {
    if (!target?.addEventListener) return;
    const h = safe(fn);
    target.addEventListener(type, h, capture);
    undo.push(() => target.removeEventListener?.(type, h, capture));
  };

  const onClick = (e: any) => {
    // A page whose address holds a credential (getPath -> null) reports nothing, clicks included.
    if (path == null) return;
    // Clicking a <label> makes the browser click its control a moment later: that second click is the same tap, not another.
    if (labelTarget && e?.target === labelTarget && env.now() - labelAt < 100) { labelTarget = null; return; }
    labelTarget = null;
    const d = describeClick(e?.target, { labelAttrs: options.labelAttrs, origin: win?.location?.origin });
    // Whatever was clicked inside a <label> (the label itself, or a named span in it), its control is about to get the browser's own click.
    const lab = closest(e?.target, 'label');
    if (lab && lab.control && lab.control !== e.target) { labelTarget = lab.control; labelAt = env.now(); }
    if (!d) return;
    // Named: a data-track name, or (outside a text field) a label from labelAttrs or a link target. Everything else is only counted.
    const named = Boolean(d.track) || (d.kind !== 'field' && Boolean(d.label || d.to));
    if (!named) { otherClicks++; return; }
    // A registered name says everything the tag, role and label would, so only the name (and where a link goes) is sent.
    push('click', d.track ? { track: d.track, to: d.to } : d);
  };

  const onError = (kind: string, error: unknown, src = '', line?: number, col?: number) => {
    if (path == null || currentPath() == null) return;
    // Messages and arbitrary rejection values may contain submitted work or credentials.
    const name = error instanceof Error && /^(?:Type|Reference|Syntax|Range|URI|Eval|Aggregate|Abort|Network)?Error$/.test(error.name)
      ? error.name : kind === 'promise' ? 'Rejection' : 'Error';
    const file = src.split(/[?#]/)[0].split('/').pop() ?? '';
    const key = [kind, name, file, line, col].join('|');
    if (seenErrors.has(key) || errorsThisVisit >= 20) return;
    seenErrors.add(key);
    errorsThisVisit++;
    push('js_error', { kind, name, src: /^[\w.-]{1,96}\.m?js$/.test(file) ? file : undefined, line, col });
  };

  // Time to response headers. Never read the body, which can be a file or a live stream.
  const wrapFetch = () => {
    const original: typeof fetch = win?.fetch;
    if (typeof original !== 'function') return;
    let active = true;
    const tracked: typeof fetch = function (this: unknown, ...args) {
      const pending = original.apply(this, args);
      try {
        const page = path;
        if (!active || page == null || currentPath() == null) return pending;
        const [input, init] = args;
        const req = input instanceof Request ? input : undefined;
        const url = new URL(req?.url ?? String(input), doc.baseURI ?? win.location.origin);
        if (url.origin !== win.location.origin || !url.pathname.startsWith('/api/') || /^\/api\/events\/?$/.test(url.pathname)) return pending;
        const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
        if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)) return pending;
        const start = env.now();
        const record = safe((response?: Response) => {
          if (!active || currentPath() == null) return;
          const id = response?.headers.get('x-request-id');
          const requestId = id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ? id : undefined;
          push('api_request', { method, requestId, status: response?.status ?? 0, durationMs: Math.max(0, env.now() - start) }, page);
        });
        return pending.then(response => { record(response); return response; }, error => { record(); throw error; });
      } catch { return pending; }
    };
    win.fetch = tracked;
    undo.push(() => { active = false; if (win.fetch === tracked) win.fetch = original; });
  };

  const wrapHistory = () => {
    const h = win?.history;
    if (!h) return;
    for (const m of ['pushState', 'replaceState'] as const) {
      const orig = h[m];
      if (typeof orig !== 'function') continue;
      h[m] = function (this: unknown, ...args: unknown[]) {
        const r = orig.apply(this, args);
        try { pageView(undefined, m === 'pushState' ? 'push' : 'replace'); } catch { /* never into the page */ }
        return r;
      };
      undo.push(() => { h[m] = orig; });
    }
  };

  const start = () => {
    if (running || !enabled || !doc) return;
    running = true;
    try {
      if (currentPath() != null && loadVisit()) visitStart();
      visibleSince = doc.visibilityState === 'hidden' ? 0 : env.now();
      on(doc, 'click', onClick, true);
      on(win, 'error', (e) => onError('error', e?.error, e?.filename, e?.lineno, e?.colno));
      on(win, 'unhandledrejection', (e) => onError('promise', e?.reason));
      on(win, 'popstate', () => pageView(undefined, 'pop'));
      on(win, 'hashchange', () => pageView(undefined, 'hash'));
      on(doc, 'visibilitychange', () => {
        if (doc.visibilityState === 'hidden') { leave('hidden'); visibleSince = 0; flush(true); }
        else { visibleSince = env.now(); pageStart = env.now(); left = false; }
      });
      on(win, 'pagehide', () => { leave('close'); flush(true); });
      wrapHistory();
      pageView(undefined, 'load');
      wrapFetch();
    } catch { /* tracking is optional */ }
  };

  const stop = () => {
    running = false;
    if (timer != null) env.clearTimeout(timer);
    timer = null;
    for (const u of undo.splice(0)) { try { u(); } catch { /* ignore */ } }
  };

  return {
    start: safe(start),
    stop: safe(stop),
    track: safe((name, props) => { if (currentPath() != null) push(name, props ?? {}); }),
    pageView: safe((p, via) => pageView(p, via)),
    flush: safe((unload) => flush(Boolean(unload))),
    visitId: () => vid,
    state: () => ({ queued: queue.length, dropped, backoffMs: backoff, path, sent }),
  };
}
