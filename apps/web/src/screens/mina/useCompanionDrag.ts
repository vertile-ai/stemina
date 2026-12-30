import { useEffect, useRef, type DragEvent, type PointerEvent } from 'react';

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Move the sprite without moving its layout slot or replacing the walk and jump transforms. */
export function useCompanionDrag(surface: 'home' | 'chat') {
  const ref = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const grip = useRef<{ id: number; x: number; y: number } | null>(null);

  function place(node: HTMLDivElement, left: number, top: number) {
    const rect = node.getBoundingClientRect();
    const area = node.closest(surface === 'home' ? '.dashboard-hero' : '.mina-dock')!;
    const frame = area.getBoundingClientRect();
    const ceiling = surface === 'home' ? area.querySelector('header')!.getBoundingClientRect().bottom : 36;
    const floor = surface === 'chat' ? frame.top : area.querySelector('form')!.getBoundingClientRect().top;
    // Keep the whole walking lap on screen even if the learner grabs a companion mid-stride.
    const travel = node.closest<HTMLElement>('.companion-travel');
    const stride = travel ? travel.getBoundingClientRect().left - travel.parentElement!.getBoundingClientRect().left : 0;
    const reach = travel ? Math.min(innerWidth * .06, 66) : 0;
    offset.current.x += clamp(left, frame.left + reach + stride, frame.right - rect.width - reach + stride) - rect.left;
    offset.current.y += clamp(top, Math.max(0, ceiling), floor - rect.height) - rect.top;
    node.style.translate = `${offset.current.x}px ${offset.current.y}px`;
  }

  useEffect(() => {
    function fit() {
      const node = ref.current;
      if (node && (offset.current.x || offset.current.y)) {
        const rect = node.getBoundingClientRect();
        place(node, rect.left, rect.top);
      }
    }
    const area = ref.current?.closest(surface === 'home' ? '.dashboard-hero' : '.mina-dock');
    const observer = new ResizeObserver(fit);
    if (area) observer.observe(area);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [surface]);

  function release(e: PointerEvent<HTMLDivElement>) {
    if (grip.current?.id !== e.pointerId) return;
    grip.current = null;
    delete e.currentTarget.dataset.dragging;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  return {
    ref,
    onDragStart: (e: DragEvent) => e.preventDefault(),
    onContextMenu: (e: React.MouseEvent) => { if (grip.current) e.preventDefault(); },
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (!e.isPrimary || e.button !== 0) return;
      const node = e.currentTarget;
      const before = node.getBoundingClientRect();
      const x = (e.clientX - before.left) / before.width;
      const y = (e.clientY - before.top) / before.height;
      node.dataset.dragging = '';
      if (node.hasAttribute('data-arriving')) {
        for (const animation of node.getAnimations()) animation.finish();
        const landed = node.getBoundingClientRect();
        place(node, e.clientX - x * landed.width, e.clientY - y * landed.height);
      }
      const rect = node.getBoundingClientRect();
      grip.current = { id: e.pointerId, x: e.clientX - rect.left, y: e.clientY - rect.top };
      node.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const g = grip.current;
      if (g?.id === e.pointerId) place(e.currentTarget, e.clientX - g.x, e.clientY - g.y);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
}
