import { useEffect, useState, type PointerEvent } from 'react';
import { buttons, loaders, progress, reactions } from '../src/motion';
import { Button, Icon } from '../src/web';
import { AddButton, CheerButton, ClaimButton, ClearButton, ClipboardButton, DayNightButton, DeleteButton, ExportButton, GlassButton, HoldButton, JoinButton, Loader, MagnetButton, PressButton, ProgressArt, Rating, Reaction, ShareButton, SlamButton, play } from '../src/web/motion';
import { sample, type Collection } from './example';

const OPTIONS: [string, string, string] = ['Copy link', 'Copy text', 'Save'];
function Press({ kind, look }: { kind: string; look: buttons.ButtonLook }) {
  const [done, finish] = useState(false);
  const [message, say] = useState('');
  const yes = () => finish(true);
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => finish(false), kind === 'void' ? 4600 : 2600);
    return () => clearTimeout(id);
  }, [done, kind]);
  const state = { done, onClick: yes };
  switch (kind) {
    case 'hold': return <HoldButton label={done ? 'Sent' : 'Hold to send'} done={done} look={look} onDone={yes} ms={look === buttons.launch ? 700 : 850} />;
    case 'ring': return <HoldButton label={done ? 'Day 4' : 'Hold'} done={done} look={look} onDone={yes} ms={900} />;
    case 'shred': return <DeleteButton label="Delete draft" doneLabel="Deleted" {...state} />;
    case 'merge': return <div className="pg-stack"><ShareButton label="Share" options={OPTIONS} onPick={i => say(OPTIONS[i] + ' selected')} /><p role="status" className="sr-only">{message}</p></div>;
    case 'balloon': return <CheerButton label="Cheer" doneLabel="Bravo!" done={done} onDone={yes} />;
    case 'void': return <ClearButton label="Clear" doneLabel="All clear" {...state} />;
    case 'join': return <JoinButton label="Join" doneLabel="You're in" {...state} />;
    case 'add': return <AddButton label={done ? 'On your list' : 'Add to list'} added={done} onChange={finish} />;
    case 'magnet': return <MagnetButton label={done ? 'Attached' : 'Pull me'} on={done} onClick={() => finish(!done)} />;
    case 'dodge': return <ClaimButton label={done ? 'Yours!' : 'Claim'} {...state} />;
    case 'copy': return <ClipboardButton code="A7K3F2" label="Copy code A7K3F2" doneLabel="Copied" done={done} onClick={() => { void navigator.clipboard?.writeText('A7K3F2'); yes(); }} />;
    case 'geo': return <ExportButton label="Export PNG" doneLabel="Exported" {...state} />;
    case 'glass': return <GlassButton label="Press to zoom" />;
    case 'day': return <DayNightButton dark={!done} label={done ? 'Nightfall' : 'Sunrise'} onClick={() => finish(!done)} />;
    case 'slam': return <SlamButton label="Go" doneLabel="Done" {...state} />;
    default: return <PressButton label={kind} look={look as buttons.PressLook} />;
  }
}
const button = (id: string, name: string, kind: string, look: buttons.ButtonLook, hint?: string) => sample(id, name, <Press kind={kind} look={look} />, hint, look.stage);

function Respond({ look, name }: { look: reactions.ReactionLook; name: string }) {
  const [n, set] = useState(0);
  const repeat = look === reactions.stream;
  return <div className="pg-center"><Reaction label={name} pressed={n > 0} count={look.showsCount ? (look === reactions.flip ? 9999 : 96) + n : undefined}
    size={look.size && 132} onPress={() => set(i => repeat ? i + 1 : 1 - i)} look={look} repeat={repeat} /></div>;
}
const respond = (id: string, name: string, look: reactions.ReactionLook, hint?: string) =>
  sample(id, name, <Respond look={look} name={name} />, hint, look.stage);

function Stars() {
  const [v, set] = useState(3);
  return <div className="pg-center"><Rating value={v} label="Stars" onChange={set} size={54} /></div>;
}

/** One small control that reads on any stage: finish or reset, one step back, one step on. The object itself can also be
 *  dragged: along a bar, around a ring. */
function Fill({ name, look, total }: { name: string; look: progress.ProgressLook; total: number }) {
  const [n, set] = useState(Math.round(total * .6));
  const [held, hold] = useState(false);
  const step = total === 100 ? 10 : 1;
  const to = (k: number) => {
    const next = Math.max(0, Math.min(total, k));
    if (next !== n) { play('tick'); set(next); }
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.querySelector('svg')!.getBoundingClientRect();
    const k = look.w
      ? (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) / (2 * Math.PI) + 1) % 1
      : (e.clientX - r.x) / r.width;
    to(Math.round((k * total) / step) * step);
  };
  return <div className="pg-fill">
    <div className="pg-fill-art" data-drag={!look.fall} onPointerMove={drag} onLostPointerCapture={() => hold(false)}
      onPointerDown={e => { if (look.fall || e.button) return; e.currentTarget.setPointerCapture(e.pointerId); hold(true); drag(e); }}>
      <ProgressArt look={look} label={name} value={n} total={total} follow={held} />
    </div>
    <div className="pg-fill-bar">
      <button type="button" aria-label={(n === total ? 'Reset ' : 'Finish ') + name} onClick={() => set(n === total ? 0 : total)}><Icon name={n === total ? 'replay' : 'check'} /></button>
      <button type="button" aria-label={'Step back ' + name} disabled={n === 0} onClick={() => to(n - step)}><Icon name="chevron_left" /></button>
      <button type="button" aria-label={'Step on ' + name} disabled={n === total} onClick={() => to(n + step)}><Icon name="chevron_right" /></button>
    </div>
  </div>;
}
const fill = (id: string, name: string, look: progress.ProgressLook, total = 100) =>
  sample(id, name, <Fill {...{ name, look, total }} />, look.fall ? '' : 'Drag the object', look.stage);

function Wait({ name, look }: { name: string; look: loaders.LoaderLook }) {
  const [done, set] = useState(false);
  return <div className="flex flex-col items-center gap-1"><Loader look={look} label={done ? 'Ready' : 'Loading…'} done={done} />
    <Button variant="quiet" size="sm" aria-label={(done ? 'Replay ' : 'Finish ') + name} onClick={() => set(!done)}>{done ? 'Replay' : 'Finish'}</Button>
  </div>;
}
const wait = (id: string, name: string, look: loaders.LoaderLook, hint?: string) => sample(id, name, <Wait name={name} look={look} />, hint, look.stage);

export const actions: Collection = {
  Buttons: [
    button('29-button-plane', 'Paper plane', 'hold', buttons.launch, 'Hold · release to cancel'),
    button('29-button-dodge', 'Catch me', 'dodge', buttons.claim, 'Chase the button'),
    button('29-button-glass', 'Liquid glass', 'glass', buttons.lens, 'Hold to magnify'),
    button('29-button-shred', 'Shredder', 'shred', buttons.shred),
    button('29-button-mercury', 'Split actions', 'merge', buttons.mercury, 'Pick an action · demo'),
    button('29-button-balloon', 'Balloon', 'balloon', buttons.balloon, 'Tap three times'),
    button('29-button-daynight', 'Day & night', 'day', buttons.daynight),
    button('29-button-slam', 'Spring feedback', 'slam', buttons.slam),
    button('29-button-magnet 01-rm11-04', 'Magnet', 'magnet', buttons.magnet, 'Drag and release'),
    button('29-button-blackhole', 'Black hole', 'void', buttons.blackhole),
    button('21-diffuse-charge', 'Charge', 'hold', buttons.charge, 'Hold to fill'),
    button('16-geo-button', 'Export', 'geo', buttons.exporter, 'Demo only'),
    button('05-rm24-04', 'Check in', 'ring', buttons.ring, 'Press and hold'),
    button('15-ticket', 'Ticket', 'join', buttons.ticket),
    button('20-brut-button 20-brut-collision 20-brut-press', 'Add to list', 'add', buttons.addTick),
    button('17-ice-button', 'Frost', 'Start', buttons.frost),
    button('18-mono-button', 'Monochrome', 'Start', buttons.mono),
    button('19-neumorph-button', 'Soft press', 'Launch', buttons.soft),
    button('copy', 'Clipboard', 'copy', buttons.clipboard),
  ],
  Reactions: [
    respond('35-like-jelly', 'Jelly heart', reactions.jelly),
    respond('35-like-pixel', 'Pixel console', reactions.pixel),
    respond('35-like-paw', 'Paw stamp', reactions.paw),
    respond('35-like-neon', 'Neon tube', reactions.circuit),
    respond('35-like-flip', 'Desk counter', reactions.flip, 'Cross 10,000'),
    respond('35-like-water', 'Liquid heart', reactions.flask),
    respond('35-like-spring', 'Thumbs up', reactions.spring),
    respond('35-like-arrow', 'Cupid', reactions.arrow, 'Hold and release'),
    respond('35-like-beads', 'Magnetic beads', reactions.beads),
    respond('35-like-hold', 'Stream', reactions.stream, 'Hold to repeat'),
    respond('15-favorite 21-diffuse-like 32-glow-heart', 'Like', reactions.like),
    respond('20-brut-check', 'Gold star', reactions.favourite),
    respond('bookmark', 'Ribbon', reactions.bookmark),
    sample('15-star-rating', 'Rating', <Stars />, '', reactions.favourite.stage),
  ],
  Progress: [
    fill('27-progress-liquid', 'Liquid tube', progress.tube),
    fill('27-progress-fuse', 'Fuse', progress.fuse),
    fill('27-progress-zipper', 'Zipper', progress.zipper),
    fill('27-progress-ink', 'Ink brush', progress.brush),
    fill('27-progress-lego', 'Building blocks', progress.bricks, 10),
    fill('27-progress-laser', 'Laser', progress.laser),
    fill('27-progress-flap', 'Split flaps', progress.flaps),
    fill('27-progress-magma', 'Lava', progress.lava),
    fill('27-progress-jelly', 'Jelly', progress.jelly),
    fill('27-progress-cyber', 'Equalizer', progress.levels),
    fill('04-rm23-03', 'Sound track', progress.wave),
    fill('16-geo-progress', 'Export', progress.pill),
    fill('20-brut-progress', 'Ink oval', progress.inkOval),
    fill('17-ice-progress', 'Milestones', progress.steps),
    fill('18-mono-progress', 'Three steps', progress.stages),
    fill('19-neumorph-progress', 'Segments', progress.segments, 8),
    fill('21-diffuse-sync', 'Orbit', progress.ring),
    fill('32-glow-progress', 'Glow', progress.bar),
    fill('flask', 'Flask', progress.flask, 5),
  ],
  Loaders: [
    wait('30-loading-dots', 'Bounce', loaders.dots),
    wait('ruler', 'Ruler', loaders.ruler), wait('springs', 'Springs', loaders.springs),
    wait('tubes', 'Test tubes', loaders.tubes), wait('pod', 'Pea pod', loaders.pod),
    wait('30-loading-ring', 'Light ring', loaders.ring),
    wait('30-loading-jelly', 'Hungry cell', loaders.cell),
    wait('30-loading-tape', 'Cassette', loaders.tape),
    wait('30-loading-flip', 'Elapsed time', loaders.flip),
    wait('30-loading-water', 'Water drops', loaders.drops),
    wait('30-loading-blocks', 'Blocks', loaders.blocks),
    wait('30-loading-radar', 'Radar', loaders.radar),
    wait('30-loading-petals', 'Bloom', loaders.petals),
    wait('30-loading-rocket', 'Lift-off', loaders.rocket),
    wait('17-ice-loader', 'Ice ring', loaders.ice),
    wait('18-mono-loader', 'Pulse', loaders.pulse),
    wait('19-neumorph-loader', 'Spokes', loaders.spokes),
  ],
};
