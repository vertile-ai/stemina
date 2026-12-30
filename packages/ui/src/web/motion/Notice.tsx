// Notices on the web: a stack of toasts, an island that grows into a card, a receipt from the edge, notices filed onto a
// timeline, a bottom sheet and a confirm dialog. Positions and pictures come from ../../motion/notices.ts, shared with the
// phone. Dialogs are the native <dialog>: it traps focus, closes on Escape and makes the page behind inert.
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Button, IconButton } from '../Button';
import { cx } from '../cx';
import { NOTICE_MS, RECEIPT_MS, SWIPE_PX, badge, ice, island, islandKey, mark, orbit, paper, receipt, stackHeight, stackPose, stamp, surface, thumb, useCountdown, useLeaving } from '../../motion/notices';
import { easeBack, lerp } from '../../motion/scene';
import { useOnce, useSpring } from '../../motion/hooks';
import { SceneView, useStill, useWidth } from './Scene';
import './notice.css';

export interface NoticeItem {
  id: string; title: string; body?: string; icon?: ReactNode;
  /** Draws the notice's glossy badge, coloured by kind, when there is no `icon`. */
  kind?: 'saved' | 'comment' | 'warning';
}

const CARD = 68;
/** An element's outer size (padding included), for the scene drawn behind it. */
function useBox<E extends HTMLElement>() {
  // A callback ref: the element may mount later than the component (a receipt appears when shown).
  const [el, ref] = useState<E | null>(null);
  const [size, set] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    if (!el) return;
    const o = new ResizeObserver(([e]) => set([e.borderBoxSize[0].inlineSize, e.borderBoxSize[0].blockSize]));
    o.observe(el);
    return () => o.disconnect();
  }, [el]);
  return [ref, size] as const;
}
/** One card of a stack, on its paper. It drops in from above with a small overshoot, sinks a layer (down, smaller,
 *  darker) as newer cards arrive, and with `leaving` slides on the way it was thrown, or to the right. */
function StackCard({ item, i, open, leaving, onDismiss, onPick }: {
  item: NoticeItem; i: number; open: number; leaving?: boolean; onDismiss?: (id: string) => void; onPick?: (id: string) => void;
}) {
  const still = useStill();
  const [dx, setDx] = useState<number | null>(null);
  const [born, setBorn] = useState(false);
  useEffect(() => setBorn(true), []);
  const start = useRef(0);
  const [ref, [w]] = useBox<HTMLLIElement>();
  const enter = useSpring(born ? 1 : 0, still, { stiffness: 160, damping: 12 });
  const out = useSpring(leaving ? 1 : 0, still, { stiffness: 220, damping: 26 }).v;
  const way = dx !== null && dx < 0 ? -1 : 1;
  // Put back by the caller (an undo) while it was leaving: it returns to its place.
  useEffect(() => { if (!leaving) setDx(null); }, [leaving]);
  const layer = useSpring(i, still, { stiffness: 240, damping: 21 }).v;
  const pose = stackPose(layer, open, CARD);
  const behind = leaving || (i > 0 && open < 0.5);
  const down = (e: PointerEvent) => { if (!onDismiss || leaving) return; start.current = e.clientX; setDx(0); };
  // The card takes the pointer only once it moves, so a plain click still reaches its buttons.
  const move = (e: PointerEvent) => {
    if (dx === null || leaving) return;
    const d = e.clientX - start.current;
    if (Math.abs(d) > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    setDx(d);
  };
  const up = () => { if (dx !== null && Math.abs(dx) > SWIPE_PX) onDismiss?.(item.id); else setDx(null); };
  const x = (dx ?? 0) + way * out * (w + 40);
  const y = pose.y - (1 - enter.v) * 90;
  // Paper stays solid in the hand, or two notices' words read through each other; it only fades on its way out.
  const fade = Math.min(1, enter.v * 2, Math.max(0, 2 - out * 2));
  return (
    <li ref={ref} inert={behind} aria-hidden={behind || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => !leaving && setDx(null)}
      style={{ zIndex: leaving ? 11 : 10 - i, opacity: pose.o * fade, transform: `translate(${x}px, ${y}px) rotate(${way * out * 6}deg) scale(${pose.s})` }}
      data-stage="light" className="absolute inset-x-0 top-0 isolate flex h-17 touch-pan-y items-center gap-3 pl-3 text-ink origin-top">
      <SceneView scene={surface(w, CARD, (w, h) => paper(w, h, pose.dim))} className="pointer-events-none absolute top-0 left-0 -z-10" />
      <span className="flex size-10 flex-none items-center justify-center">
        {item.icon ?? <SceneView scene={badge} frame={{ v: enter.v, text: item.kind ?? 'saved' }} width={40} height={40} />}
      </span>
      <button type="button" onClick={() => onPick?.(item.id)} className="min-w-0 flex-1 cursor-pointer self-stretch text-left">
        <span className="block truncate text-15 font-bold text-ink">{item.title}</span>
        {item.body && <span className="block truncate text-13 text-ink-2">{item.body}</span>}
      </button>
      {onDismiss && <IconButton icon="close" label={`Dismiss ${item.title}`} tone="plain" onClick={() => onDismiss(item.id)} />}
    </li>
  );
}

/** Newest notice in front, older ones peeking out behind it. Hover, focus or "Show all" fans them into a list; drag one
 *  sideways to throw it away. With `ms` each leaves by itself, the count paused while the stack is open. */
export function NoticeStack({ items, onDismiss, onPick, ms, label = 'Notifications', className }: {
  items: NoticeItem[]; onDismiss?: (id: string) => void; onPick?: (id: string) => void; ms?: number; label?: string; className?: string;
}) {
  const still = useStill();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pinned, setPinned] = useState(false);
  const opened = hover || focus || pinned;
  const open = useSpring(opened ? 1 : 0, still, { stiffness: 260, damping: 22 }).v;
  const gone = useLeaving(items, still ? 0 : 600);
  const oldest = items[items.length - 1];
  useCountdown(ms ? oldest?.id : null, ms ?? NOTICE_MS, opened, () => oldest && onDismiss?.(oldest.id));
  const h = stackHeight(useSpring(items.length, still, { stiffness: 240, damping: 31 }).v, open, CARD);
  return (
    <section aria-label={label} className={cx('flex flex-col gap-2', className)} onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={() => setHover(false)} onFocus={() => setFocus(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocus(false)}>
      <ol role="status" className="relative" style={{ height: h }}>
        {[...items.map((item, at) => ({ item, at, leaving: false })), ...gone.map((g) => ({ ...g, leaving: true }))].map(({ item, at, leaving }) => (
          <StackCard key={item.id} item={item} i={at} open={open} leaving={leaving} onDismiss={onDismiss} onPick={onPick} />
        ))}
      </ol>
      {items.length > 1 && (
        <Button variant="quiet" size="sm" aria-expanded={opened} onClick={() => setPinned(!pinned)} className="self-end">
          {pinned ? 'Show less' : `Show all ${items.length}`}
        </Button>
      )}
    </section>
  );
}

/** A pill that grows into a card in place, its text arriving once the shape has grown. `files` show as small thumbnails.
 *  Click it again, its Close pill or Escape to shrink it; focus goes back to the pill. */
export function Island({ title, badge, files, open, onOpenChange, children, className }: {
  title: string; badge?: ReactNode; files?: string[]; open: boolean; onOpenChange: (open: boolean) => void; children?: ReactNode; className?: string;
}) {
  const still = useStill();
  const k = useSpring(open ? 1 : 0, still, { stiffness: 230, damping: 21 }).v;
  const [wrap, full] = useWidth<HTMLDivElement>(340);
  const inner = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [tall, setTall] = useState(160);
  useEffect(() => { if (open && inner.current) setTall(inner.current.offsetHeight); }, [open, full]);
  const w = Math.min(full, 360);
  const bw = lerp(Math.min(w, 220), w, k);
  const bh = lerp(48, 48 + tall, k);
  const close = () => { onOpenChange(false); trigger.current?.focus(); };
  return (
    <div ref={wrap} className={cx('flex justify-center', className)} onKeyDown={(e) => { if (e.key === 'Escape' && open) close(); }}>
      <div data-stage="dark" className="relative isolate text-ink" style={{ width: bw, height: bh }}>
        <SceneView scene={surface(bw, bh, island)} className="pointer-events-none absolute top-0 left-0 -z-10" />
        <div className="absolute inset-0 overflow-hidden rounded-24">
          <button ref={trigger} type="button" aria-expanded={open} onClick={() => (open ? close() : onOpenChange(true))}
            className="flex h-12 w-full cursor-pointer items-center gap-2 px-4 text-left">
            <span aria-hidden className="ui-island-dot size-2.5 flex-none rounded-pill" />
            <span className="min-w-0 flex-1 truncate text-15 font-bold">{title}</span>
            {badge}
          </button>
          <div ref={inner} inert={!open} className="absolute inset-x-0 top-12 flex flex-col gap-3 px-4 pt-1 pb-4" style={{ width: w, opacity: Math.max(0, (k - 0.55) / 0.45), transform: `translateY(${(1 - k) * 8}px)` }}>
            {files && files.length > 0 && (
              <ul className="flex flex-col gap-2">
                {files.map((name) => (
                  <li key={name} className="flex items-center gap-3">
                    <SceneView scene={thumb} frame={{ text: name }} width={32} height={40} className="flex-none" />
                    <span className="min-w-0 truncate text-14">{name}</span>
                  </li>
                ))}
              </ul>
            )}
            {children}
            <button type="button" onClick={close} className="ui-island-key relative isolate flex h-11 w-24 items-center justify-center self-end text-14 font-bold">
              <SceneView scene={surface(96, 44, islandKey)} width={96} height={44} className="pointer-events-none absolute top-0 left-0 -z-10" />
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A receipt that unrolls from the right edge of its positioned parent and is stamped. It leaves after six seconds; hover
 *  or focus pauses the count. Pass a new `notice.id`, from 1 up, for each event (a save, then its undo). */
export function Receipt({ notice, onUndo, onClose, className }: {
  notice: { id: number; title: string; body?: string } | null; onUndo?: () => void; onClose: () => void; className?: string;
}) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const k = useSpring(notice ? 1 : 0, still, { stiffness: 260, damping: 24 }).v;
  const inked = useOnce(notice?.id, 650, still);
  // Each new receipt feeds in again; closing slides it back out.
  const feed = useOnce(notice?.id, 520, still);
  const last = useRef(notice);
  if (notice) last.current = notice;
  const shown = last.current;
  useCountdown(notice?.id, RECEIPT_MS, held, onClose);
  const [box, [w, h]] = useBox<HTMLDivElement>();
  const slide = notice ? Math.min(1, k) * easeBack(feed) : k;
  if (!shown || k < 0.01) return null;
  return (
    // It slides in from the right edge, tilted, and settles flat.
    <div ref={box} role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      data-stage="light" className={cx('absolute right-0 isolate flex items-center gap-3 py-3 pr-4 pl-8 text-ink origin-bottom-right', className)}
      style={{ transform: `translateX(${(1 - slide) * 110}%) rotate(${(1 - slide) * -8}deg)`, opacity: Math.min(1, slide * 3) }}>
      <SceneView scene={surface(w, h, receipt)} className="pointer-events-none absolute top-0 left-0 -z-10" />
      <SceneView scene={stamp} frame={{ v: inked }} width={44} height={44} className="flex-none" />
      <div className="min-w-0">
        <p className="text-15 font-bold text-ink">{shown.title}</p>
        {shown.body && <p className="text-13 text-ink-2">{shown.body}</p>}
      </div>
      {onUndo && <Button variant="secondary" size="sm" onClick={onUndo}>Undo</Button>}
    </div>
  );
}

/** Notices fly from a source along their own arcs onto a timeline and stay there. Change `run` to file them again. */
export function Filed({ titles, run, className }: { titles: string[]; run: unknown; className?: string }) {
  const still = useStill();
  const v = useOnce(run, 1500, still);
  return (
    <div role="status" className={className}>
      <SceneView scene={orbit} frame={{ v, text: titles.join('|') }} className="block" />
      <p className="sr-only">{v >= 1 ? `${titles.length} notices filed: ${titles.join(', ')}` : ''}</p>
    </div>
  );
}

/** A native modal dialog that springs in and out: `k` 0 to 1. It closes after its exit has played. */
function useDialog(open: boolean, onClose: () => void, spring = { stiffness: 300, damping: 24 }) {
  const ref = useRef<HTMLDialogElement>(null);
  const still = useStill();
  const k = useSpring(open ? 1 : 0, still, spring).v;
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);
  const gone = !open && k < 0.02;
  useEffect(() => { if (gone && ref.current?.open) ref.current.close(); }, [gone]);
  const props = {
    ref,
    // Escape asks the owner to close, so the exit can play before the dialog leaves.
    onCancel: (e: { preventDefault: () => void }) => { e.preventDefault(); onClose(); },
    onClick: (e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) onClose(); },
  };
  return { k, props };
}

/** A bottom sheet. The page (`children`) steps back behind it, smaller and rounded, as on iOS. Drag the handle down,
 *  press Escape or tap outside to close. */
export function SheetStage({ open, onClose, title, sheet, children, className }: {
  open: boolean; onClose: () => void; title: string; sheet: ReactNode; children: ReactNode; className?: string;
}) {
  const { k, props } = useDialog(open, onClose, { stiffness: 260, damping: 26 });
  const still = useStill();
  const [pull, setPull] = useState({ y: 0, held: false });
  const dy = useSpring(pull.y, still || pull.held || k < 0.02).v;
  const start = useRef(0);
  useEffect(() => { if (open) setPull({ y: 0, held: false }); }, [open]);
  const back = () => setPull({ y: 0, held: false });
  // Let go far down, it leaves from there; otherwise it springs back up.
  const up = () => { if (pull.y > 90) { setPull({ y: pull.y, held: false }); onClose(); } else back(); };
  return (
    <div className={cx('overflow-hidden rounded-16 bg-ink', className)}>
      <div className="origin-top bg-bg" style={{ transform: `scale(${1 - 0.06 * k}) translateY(${k * 10}px)`, borderRadius: 16 * k, opacity: 1 - 0.35 * k }}>{children}</div>
      {/* The sheet scrolls, not the dialog: a dialog that scrolls cuts the shadow and shows a bar while the sheet is pulled. */}
      <dialog {...props} aria-label={title} className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto w-full max-w-xl overflow-visible bg-transparent p-0 text-ink backdrop:bg-transparent">
        <div data-stage="light" className="ui-sheet max-h-dvh overflow-y-auto rounded-t-24 px-4 pb-6 text-ink" style={{ transform: `translateY(max(0px, calc(${(1 - k) * 100}% + ${dy}px)))` }}>
          <div aria-hidden onPointerDown={(e) => { start.current = e.clientY; setPull({ y: 0, held: true }); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => pull.held && setPull({ y: Math.max(0, e.clientY - start.current), held: true })} onPointerUp={up} onPointerCancel={back}
            className="flex h-8 cursor-grab touch-none items-center justify-center">
            <span className="h-1.5 w-10 rounded-pill bg-line-strong" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-sans text-20 font-bold">{title}</h2>
            <IconButton icon="close" label="Close" tone="soft" onClick={onClose} />
          </div>
          {sheet}
        </div>
      </dialog>
    </div>
  );
}

/** Asks before a change. Confirming turns the badge's "!" into a tick and the title into `doneTitle`; the confirm button
 *  then reads Done and closes. Enter confirms, Escape cancels. */
export function ConfirmDialog({ open, title, body, confirmLabel, doneTitle, onConfirm, onClose }: {
  open: boolean; title: string; body?: string; confirmLabel: string; doneTitle: string; onConfirm: () => void; onClose: () => void;
}) {
  const still = useStill();
  const { k, props } = useDialog(open, onClose);
  const id = useId();
  const [done, setDone] = useState(false);
  // showModal focuses the first button (Cancel); Enter should confirm, so focus moves to the confirm button.
  useEffect(() => { if (open) { setDone(false); props.ref.current?.querySelector<HTMLElement>('[data-confirm]')?.focus(); } }, [open]);
  const flip = useOnce(done || null, 420, still);
  const [pane, [pw, ph]] = useBox<HTMLDivElement>();
  return (
    <dialog {...props} aria-labelledby={id} className="m-auto w-[min(92vw,380px)] overflow-visible bg-transparent p-0 text-ink backdrop:bg-ink/40">
      <div ref={pane} data-stage="light" className="relative isolate flex flex-col items-center gap-3 p-6 text-center text-ink" style={{ transform: `scale(${0.86 + 0.14 * k})`, opacity: Math.min(1, k * 2) }}>
        <SceneView scene={surface(pw, ph, ice)} className="pointer-events-none absolute top-0 left-0 -z-10" />
        <SceneView scene={mark} frame={{ v: done ? flip : 0 }} width={56} height={56} />
        <h2 id={id} className="font-sans text-20 font-bold" aria-live="polite">{done ? doneTitle : title}</h2>
        {/* The question's body speaks of the change to come, so it goes once the change is done. */}
        {body && !done && <p className="text-14 text-ink-2">{body}</p>}
        <div className="mt-2 grid w-full grid-cols-2 gap-3">
          {done ? null : <Button variant="secondary" size="md" onClick={onClose}>Cancel</Button>}
          <button type="button" data-confirm data-done={done || undefined} onClick={() => (done ? onClose() : (setDone(true), onConfirm()))}
            className="ui-key min-h-11 cursor-pointer data-done:col-span-2 rounded-12 text-16 font-bold outline-offset-2 outline-brand-ink focus-visible:outline-3">{done ? 'Done' : confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
