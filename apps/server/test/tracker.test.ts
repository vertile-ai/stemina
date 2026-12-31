// The browser tracker (packages/shared/src/tracker.ts) on a fake window and document: what it reports for a click, how
// events are batched, sent at hide and close, retried with backoff and dropped when the queue is full, and that it never
// throws into the page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTracker, describeClick, type TrackerEnv, type TrackerOptions } from '@app/shared/tracker';
import { validateBatch } from '../../classes-server/events-core.mjs';

// ---- a tiny DOM

type El = { tagName: string; attrs: Record<string, string>; textContent: string; parentElement: El | null; control?: El | null; getAttribute(n: string): string | null; closest(sel: string): El | null };
function el(tag: string, attrs: Record<string, string> = {}, text = '', parent: El | null = null): El {
  const matches = (x: El, sel: string) =>
    sel.split(',').some((part) => {
      const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(part.trim());
      if (m) return m[1] in x.attrs && (m[2] === undefined || x.attrs[m[1]] === m[2]);
      return x.tagName.toLowerCase() === part.trim();
    });
  const e: El = {
    tagName: tag.toUpperCase(), attrs, textContent: text, parentElement: parent,
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
    closest(sel) {
      for (let x: El | null = e; x; x = x.parentElement) if (matches(x, sel)) return x;
      return null;
    },
  };
  return e;
}

class Listeners {
  map = new Map<string, ((e: any) => void)[]>();
  addEventListener(t: string, f: (e: any) => void) { this.map.set(t, [...(this.map.get(t) ?? []), f]); }
  removeEventListener(t: string, f: (e: any) => void) { this.map.set(t, (this.map.get(t) ?? []).filter((x) => x !== f)); }
  fire(t: string, e: any = {}) { for (const f of this.map.get(t) ?? []) f(e); }
}

function world(opts: Partial<TrackerOptions> = {}, over: Partial<TrackerEnv> = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 1;
  const sent: { url: string; body: any; via: 'fetch' | 'beacon' }[] = [];
  const store = new Map<string, string>();
  const win: any = new Listeners();
  win.location = { pathname: '/home', hash: '', origin: 'https://play.test' };
  win.navigator = { language: 'en-AU', maxTouchPoints: 0 };
  win.innerWidth = 1200; win.innerHeight = 800;
  win.Blob = class { constructor(public parts: string[]) {} };
  win.history = {
    pushState(_s: unknown, _t: string, url: string) { win.location.pathname = url; },
    replaceState(_s: unknown, _t: string, url: string) { win.location.pathname = url; },
  };
  const doc: any = new Listeners();
  doc.visibilityState = 'visible';
  doc.referrer = 'https://school.example/portal?x=1';
  const status = { code: 202, retryAfter: null as string | null, throws: false };
  const env: Partial<TrackerEnv> = {
    win, doc,
    now: () => now,
    setTimeout: (fn, ms) => { const id = nextId++; timers.push({ at: now + ms, fn, id }); return id; },
    clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
    fetch: async (url, init) => {
      if (status.throws) throw new Error('offline');
      sent.push({ url, body: JSON.parse(init.body), via: 'fetch' });
      return { status: status.code, headers: { get: (n: string) => (n.toLowerCase() === 'retry-after' ? status.retryAfter : null) } };
    },
    sendBeacon: (url, data) => { sent.push({ url, body: JSON.parse(data.parts[0]), via: 'beacon' }); return true; },
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    random: (() => { let n = 0; return () => `visit${String(++n).padStart(8, '0')}`; })(),
    ...over,
  };
  const tracker = createTracker({ app: 'play', ...opts, env });
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      timers.shift(); now = Math.max(now, t.at); t.fn();
      await new Promise((r) => setImmediate(r));
    }
    now = end;
  };
  const events = () => sent.flatMap((s) => s.body.events as any[]);
  return { tracker, win, doc, sent, status, advance, events, store, tick: (ms: number) => (now += ms), timers };
}

// ---- what a click reports

test('a click reports the control, never what was typed: fields give no text, no value, no label', () => {
  const field = el('input', { type: 'text', value: 'MY-PASSWORD', 'aria-label': 'Search' }, 'MY-PASSWORD');
  assert.deepEqual(describeClick(field, { labelAttrs: ['id'] }), { tag: 'input', role: 'input:text', kind: 'field' });
  assert.deepEqual(describeClick(el('textarea', {}, 'a long essay the learner typed')), { tag: 'textarea', role: 'textarea', kind: 'field' });
  assert.deepEqual(describeClick(el('select', {}, 'Option A Option B')), { tag: 'select', role: 'select', kind: 'field' });
  assert.ok(!JSON.stringify(describeClick(el('input', { type: 'password', value: 'hunter2' }))).includes('hunter2'));
});

test('a click is named by data-track or a developer attribute (labelAttrs), never by aria-label, title or visible text', () => {
  const named = el('button', { 'data-track': 'arena-find-match', 'aria-label': 'Find match for Kim' }, 'Find match');
  assert.deepEqual(describeClick(named), { tag: 'button', role: 'button', kind: 'control', track: 'arena-find-match' });
  const option = el('button', { 'aria-label': 'Rename Kim Nguyen', title: 'Rename Kim Nguyen' }, '2.1 M⁻² (the answer option)');
  assert.deepEqual(describeClick(option), { tag: 'button', role: 'button', kind: 'control' }, 'no label of any kind: the name is only ever data-track');
  assert.ok(!JSON.stringify(describeClick(option, { labelAttrs: ['data-action', 'id'] })).includes('Kim'));
  const nav = el('nav', {});
  assert.ok(!('label' in describeClick(el('a', { href: '/arena', 'aria-label': 'Arena' }, 'Arena', nav))!), 'not even a nav link: the destination names it');
  const act = el('button', { 'data-action': 'child:kim-the-student-id' }, 'Kim');
  assert.equal(describeClick(act, { labelAttrs: ['data-action', 'id'] })!.label, 'child', 'what follows the colon is an id and is not reported');
});

test('the control is found however deep the click target is inside it (twelve wrappers, the old walk stopped at eight)', () => {
  let outer: El = el('button', { 'data-track': 'deep.name' });
  for (let i = 0; i < 12; i++) outer = el('span', {}, '', outer);
  const inner = el('svg', {}, '', outer);
  assert.equal(describeClick(inner)!.track, 'deep.name');
});

test('data-track="off" and data-track-ignore hide a control and everything inside it; links report where they go, not their query', () => {
  const zone = el('div', { 'data-track-ignore': '' });
  assert.equal(describeClick(el('button', {}, 'Secret', zone)), null);
  assert.equal(describeClick(el('button', { 'data-track': 'off' }, 'x')), null);
  assert.equal(describeClick(el('div')), null, 'a click on empty page space is not a control click');
  const link = el('a', { href: '/practice/abc?token=SECRET#frag' }, 'Go');
  assert.equal(describeClick(link, { origin: 'https://play.test' })!.to, '/practice/abc');
  assert.equal(describeClick(el('a', { href: 'https://other.test/p?q=1' }, 'Out'), { origin: 'https://play.test' })!.to, 'other.test');
  assert.equal(describeClick(el('a', { href: '#/students/kim-id' }, 'S'))!.to, '#/students');
  assert.equal(describeClick(el('a', { href: '#notice=private' }))!.to, undefined);
  assert.equal(describeClick(el('a', { href: '#/students?name=private' }))!.to, '#/students');
  const span = el('span', {}, 'icon', el('button', { 'data-track': 'ui.close' }, ''));
  assert.equal(describeClick(span)!.track, 'ui.close', 'a click on a child of a control counts for the control');
});

// ---- the tracker

test('start records a visit and the first page view; a route change ends the page with its dwell and starts the next', async () => {
  const w = world();
  w.tracker.start();
  w.tick(4000);
  w.win.history.pushState(null, '', '/arena');
  w.tracker.flush();
  await w.advance(0);
  const ev = w.events();
  assert.deepEqual(ev.map((e) => e.n), ['visit_start', 'page_view', 'page_leave', 'page_view']);
  assert.deepEqual(ev[0].props.referrerHost, 'school.example');
  assert.deepEqual([ev[1].p, ev[1].props.via], ['/home', 'load']);
  assert.deepEqual([ev[2].p, ev[2].props.dwellMs, ev[2].props.activeMs, ev[2].props.via], ['/home', 4000, 4000, 'push']);
  assert.deepEqual([ev[3].p, ev[3].props.fromPath], ['/arena', '/home']);
  assert.deepEqual(ev.map((e) => e.s), [0, 1, 2, 3], 'events are numbered within the visit');
  assert.ok(w.sent.every((s) => s.url === '/api/events' && s.body.v === 1 && s.body.vid === w.tracker.visitId()));
});

test('a replace to the same route and a hash change that leaves the route alone report nothing', async () => {
  const w = world();
  w.tracker.start();
  w.win.history.replaceState(null, '', '/home');
  w.win.fire('hashchange');
  w.tracker.flush();
  await w.advance(0);
  assert.deepEqual(w.events().map((e) => e.n), ['visit_start', 'page_view']);
});

test('clicks are captured at the document: a named control is a row with just its name, a textarea and an unnamed button are not', async () => {
  const w = world();
  w.tracker.start();
  w.doc.fire('click', { target: el('button', { 'data-track': 'practice.start_set', 'aria-label': 'Start set, 5 questions' }, 'Start') });
  w.doc.fire('click', { target: el('textarea', {}, 'typed text') });
  assert.doesNotThrow(() => w.doc.fire('click', { get target() { throw new Error('hostile getter'); } }));
  w.tracker.flush();
  await w.advance(0);
  const clicks = w.events().filter((e) => e.n === 'click');
  assert.equal(clicks.length, 1);
  assert.deepEqual(clicks[0].props, { track: 'practice.start_set' }, 'the name says it all: no tag, role, label or text with it');
  assert.ok(!JSON.stringify(w.events()).includes('typed text'));
});

test('a click with no name is not a row, it is counted, and the count rides on the page_leave of that page', async () => {
  const w = world();
  w.tracker.start();
  w.doc.fire('click', { target: el('button', {}, 'Option text that could be an answer') }); // no data-track
  w.doc.fire('click', { target: el('button', { 'aria-label': 'Rename Kim Nguyen' }) }); // an aria-label is not a name
  w.doc.fire('click', { target: el('input', { type: 'text' }) }); // an unnamed field
  w.doc.fire('click', { target: el('input', { type: 'text', 'aria-label': 'Search' }) }); // a labelled field still is not reported
  w.doc.fire('click', { target: el('a', { href: '/arena' }, 'x') }); // a link is named by where it goes
  w.doc.fire('click', { target: el('input', { type: 'text', 'data-track': 'mina.input' }) }); // a named field click is kept
  w.tracker.pageView('/next', 'push');
  w.tracker.flush();
  await w.advance(0);
  const ev = w.events();
  assert.deepEqual(ev.filter((e) => e.n === 'click').map((e) => e.props), [{ tag: 'a', role: 'link', kind: 'control', to: '/arena' }, { track: 'mina.input' }]);
  const leave = ev.find((e) => e.n === 'page_leave')!;
  assert.equal(leave.props.other, 4, 'the unnamed button, the aria-label-only button and the two unnamed fields');
  assert.ok(!JSON.stringify(ev).includes('Option text') && !JSON.stringify(ev).includes('Kim'));
  w.tracker.pageView('/last', 'push');
  w.tracker.flush();
  await w.advance(0);
  assert.ok(!('other' in w.events().filter((e) => e.n === 'page_leave')[1].props), 'the count starts again on every page and is omitted when zero');
});

test('clicking a <label> makes the browser click its control: that is one tap, counted once', async () => {
  const w = world();
  w.tracker.start();
  const input = el('input', { type: 'checkbox' });
  const label = el('label', {}, 'Remember me');
  label.control = input;
  w.doc.fire('click', { target: label });
  w.doc.fire('click', { target: input }); // the browser's follow-up
  w.tick(500);
  w.doc.fire('click', { target: input }); // a real click on the box later is a second tap
  w.tracker.pageView('/next', 'push');
  w.tracker.flush();
  await w.advance(0);
  assert.equal(w.events().find((e) => e.n === 'page_leave')!.props.other, 2, 'the label tap (its follow-up click on the box is skipped) and the later real tap on the box');
});

test('a named element inside a <label> is one tap too: the browser\'s follow-up click on the control is not counted', async () => {
  const w = world();
  w.tracker.start();
  const input = el('input', { type: 'checkbox' });
  const label = el('label', {}, '');
  label.control = input;
  const named = el('span', { 'data-track': 'settings.remember' }, 'Remember me', label);
  w.doc.fire('click', { target: named });
  w.doc.fire('click', { target: input }); // the browser's follow-up
  w.tracker.pageView('/next', 'push');
  w.tracker.flush();
  await w.advance(0);
  assert.deepEqual(w.events().filter((e) => e.n === 'click').map((e) => e.props), [{ track: 'settings.remember' }]);
  assert.ok(!('other' in w.events().find((e) => e.n === 'page_leave')!.props), 'no extra count');
});

test('the unnamed count never leaks onto the next page: a page without a path drops it, a route change resets it', async () => {
  const w = world({ getPath: (loc: any) => (/^#key=/.test(loc.hash) ? null : loc.pathname) });
  w.tracker.start();
  w.doc.fire('click', { target: el('button', {}, 'x') });
  w.win.location.hash = '#key=SECRET';
  w.tracker.pageView(); // onto a private page: nothing reported, the count of the page just left is gone
  w.doc.fire('click', { target: el('button', {}, 'y') }); // private page: not even counted
  w.doc.fire('click', { target: el('button', { 'data-track': 'private.thing' }) }); // and not reported
  w.win.location.hash = '';
  w.win.location.pathname = '/home2';
  w.tracker.pageView();
  w.tracker.pageView('/last', 'push');
  w.tracker.flush();
  await w.advance(0);
  const leaves = w.events().filter((e) => e.n === 'page_leave');
  assert.equal(leaves[0].props.other, 1);
  assert.ok(leaves.slice(1).every((l) => !('other' in l.props)), 'the next pages start from zero');
  assert.ok(!w.events().some((e) => e.n === 'click'));
});

test('only first-party API requests report timing, status and ID without consuming responses or changing failures', async () => {
  const w = world();
  const requestId = 'dc4da961-3761-425f-9201-1300770dc66e';
  const result = new Response('private reply', { status: 403, headers: { 'x-request-id': requestId } });
  const offline = new Error('private network failure');
  const original = w.win.fetch = (url: unknown) => url === '/api/offline' ? Promise.reject(offline) : Promise.resolve(result);
  w.tracker.start();
  const call = w.win.fetch(new Request('https://play.test/api/private?token=secret', { method: 'POST', body: 'private input' }));
  w.tick(32);
  w.win.history.pushState(null, '', '/arena');
  assert.equal(await call, result);
  assert.equal(result.bodyUsed, false);
  await assert.rejects(w.win.fetch('/api/offline'), e => e === offline);
  await w.win.fetch('https://elsewhere.test/api/private');
  await w.win.fetch('/api/events?q=secret');
  w.win.location.hash = '#key=secret';
  await w.win.fetch('/api/private');
  w.tracker.flush();
  w.tracker.stop();
  assert.equal(w.win.fetch, original);
  const batch = validateBatch(w.sent[0].body);
  assert.ok(!batch.error && 'events' in batch);
  const calls = batch.events.filter(e => e.name === 'api_request');
  assert.deepEqual(calls.map(e => [e.path, e.props]), [
    ['/home', { method: 'POST', requestId, status: 403, durationMs: 32 }],
    ['/arena', { method: 'GET', status: 0, durationMs: 0 }],
  ]);
  assert.doesNotMatch(JSON.stringify(w.sent), /secret|private|offline/);
});

test('JS errors and unhandled rejections are reported once each, with the file name only', async () => {
  const w = world();
  w.tracker.start();
  const err = { message: 'x is not a function', filename: 'https://play.test/assets/app-3f2a.js?v=1', lineno: 12, colno: 4, error: new TypeError('private value') };
  w.win.fire('error', err);
  w.win.fire('error', err); // the same error again
  w.win.fire('unhandledrejection', { reason: new RangeError('bad range') });
  w.tracker.flush();
  await w.advance(0);
  const errors = w.events().filter((e) => e.n === 'js_error');
  assert.equal(errors.length, 2);
  assert.deepEqual(errors[0].props, { kind: 'error', name: 'TypeError', src: 'app-3f2a.js', line: 12, col: 4 });
  assert.ok(!JSON.stringify(errors).includes('bad range'));
  assert.deepEqual([errors[1].props.kind, errors[1].props.name], ['promise', 'RangeError']);
});

test('events go out on the timer, in batches of at most 50, without waiting for the answer', async () => {
  const w = world({ flushMs: 5000, maxBatch: 50 });
  w.tracker.start();
  for (let i = 0; i < 120; i++) w.tracker.track('mina_send', { len: i });
  assert.equal(w.sent.length, 0, 'nothing is sent while events are still arriving');
  await w.advance(5000);
  await w.advance(0);
  await w.advance(10);
  assert.ok(w.sent.length >= 3);
  assert.ok(w.sent.every((s) => s.body.events.length <= 50));
  assert.equal(w.events().length, 122, 'visit_start, page_view and 120 key actions');
  assert.equal(w.tracker.state().queued, 0);
});

test('hiding the tab or closing the page flushes with sendBeacon, and the page_leave carries the dwell time', async () => {
  const w = world();
  w.tracker.start();
  w.tick(3000);
  w.doc.visibilityState = 'hidden';
  w.doc.fire('visibilitychange');
  assert.equal(w.sent.at(-1)!.via, 'beacon');
  const leave = w.events().find((e) => e.n === 'page_leave')!;
  assert.deepEqual([leave.props.via, leave.props.dwellMs, leave.props.activeMs], ['hidden', 3000, 3000]);
  w.tick(60_000); // away
  w.doc.visibilityState = 'visible';
  w.doc.fire('visibilitychange');
  w.tick(2000);
  w.win.fire('pagehide');
  const last = w.sent.at(-1)!;
  assert.equal(last.via, 'beacon');
  const closing = last.body.events.find((e: any) => e.n === 'page_leave');
  assert.deepEqual([closing.props.via, closing.props.dwellMs, closing.props.activeMs], ['close', 2000, 2000], 'time spent hidden is not counted');
});

test('a failed send is retried later with a growing delay and nothing is lost; a 4xx drops the batch', async () => {
  const w = world({ flushMs: 1000, maxBackoffMs: 8000 });
  w.status.throws = true;
  w.tracker.start();
  w.tracker.track('lesson_open', { ref: 'l1' });
  await w.advance(1000);
  await w.advance(0);
  assert.equal(w.tracker.state().queued, 3, 'the batch went back in the queue');
  assert.equal(w.tracker.state().backoffMs, 2000);
  await w.advance(2000);
  await w.advance(0);
  assert.equal(w.tracker.state().backoffMs, 4000);
  w.status.throws = false;
  await w.advance(4000);
  await w.advance(0);
  assert.equal(w.tracker.state().queued, 0);
  assert.equal(w.tracker.state().backoffMs, 0);
  assert.deepEqual(w.events().map((e) => e.n), ['visit_start', 'page_view', 'lesson_open']);
  // a refusal for good (the server will never take this): not retried
  w.status.code = 400;
  w.tracker.track('lesson_open', { ref: 'l2' });
  await w.advance(1000); await w.advance(0);
  assert.equal(w.tracker.state().queued, 0);
});

test('a 429 waits for Retry-After before the next attempt', async () => {
  const w = world({ flushMs: 1000 });
  w.status.code = 429; w.status.retryAfter = '30';
  w.tracker.start();
  await w.advance(1000); await w.advance(0);
  assert.equal(w.tracker.state().backoffMs, 30_000);
  assert.equal(w.tracker.state().queued, 2);
  const before = w.sent.length;
  await w.advance(20_000);
  assert.equal(w.sent.length, before, 'nothing is sent inside the wait');
  w.status.code = 202;
  await w.advance(10_000); await w.advance(0);
  assert.equal(w.tracker.state().queued, 0);
});

test('when the queue is full new events are dropped and the drop is reported with the next batch', async () => {
  const w = world();
  w.tracker.start();
  for (let i = 0; i < 215; i++) w.tracker.track('mina_send', { len: i });
  assert.equal(w.tracker.state().queued, 200);
  assert.equal(w.tracker.state().dropped, 17);
  w.tracker.flush();
  await w.advance(0);
  const batch = validateBatch(w.sent[0].body);
  assert.ok('events' in batch);
  assert.equal(batch.rejected, 0);
  assert.equal(batch.events.at(-1)!.name, 'dropped');
  assert.equal(batch.events.at(-1)!.props.count, 17);
});

test('the visit id survives a reload in the same tab, and a new one starts after 30 idle minutes', async () => {
  const a = world();
  a.tracker.start();
  const id = a.tracker.visitId();
  a.tracker.flush();
  await a.advance(0);
  const b = world({}, { storage: { getItem: (k) => a.store.get(k) ?? null, setItem: (k, v) => void a.store.set(k, v) }, random: () => 'a-second-visit-id' });
  b.tracker.start();
  assert.equal(b.tracker.visitId(), id, 'the same visit continues');
  assert.ok(!b.tracker.state().queued || b.events().every((e) => e.n !== 'visit_start'));
  b.tick(31 * 60_000);
  b.tracker.track('mina_send', { len: 1 });
  assert.notEqual(b.tracker.visitId(), id);
  b.tracker.flush();
  await b.advance(0);
  assert.ok(b.events().some((e) => e.n === 'visit_start'), 'a new visit announces itself');
});

test('Do Not Track and enabled:false switch it off completely; nothing it does can throw into the page', async () => {
  const off = world({}, { win: Object.assign(new Listeners(), { navigator: { doNotTrack: '1' }, location: { pathname: '/', hash: '' }, history: {} }) as any });
  off.tracker.start();
  off.tracker.track('mina_send', {});
  off.tracker.flush();
  assert.equal(off.tracker.state().queued, 0);
  const w = world({}, { fetch: (() => { throw new Error('sync boom'); }) as any, sendBeacon: (() => { throw new Error('beacon boom'); }) as any });
  assert.doesNotThrow(() => { w.tracker.start(); w.tracker.track('x'); w.tracker.flush(); w.tracker.flush(true); w.win.fire('pagehide'); });
});

test('getPath can skip a page whose address holds a credential (Classes private links)', async () => {
  const w = world({ getPath: (loc: any) => (/^#key=/.test(loc.hash) ? null : loc.pathname) });
  w.win.location.hash = '#key=SECRETKEY';
  w.tracker.start();
  w.tracker.track('file_open');
  w.tracker.flush();
  await w.advance(0);
  assert.equal(w.sent.length, 0);
  w.win.location.hash = '';
  w.tracker.pageView();
  w.tracker.flush();
  assert.deepEqual(w.events().map(e => e.n), ['visit_start', 'page_view']);
  assert.ok(!JSON.stringify(w.events()).includes('SECRETKEY'));
});

test('closing a page fires pagehide and then a hidden visibilitychange: the page gets one page_leave, not two', async () => {
  const w = world();
  w.tracker.start();
  w.tick(1500);
  w.win.fire('pagehide');
  w.doc.visibilityState = 'hidden';
  w.doc.fire('visibilitychange');
  const sentLeaves = w.sent.flatMap((s: any) => s.body.events).filter((e: any) => e.n === 'page_leave');
  assert.equal(sentLeaves.length, 1);
  assert.deepEqual([sentLeaves[0].props.via, sentLeaves[0].props.dwellMs], ['close', 1500]);
});
