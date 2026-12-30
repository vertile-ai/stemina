'use client';

import { useEffect, useRef, useState } from 'react';

const scenes = ['desk', 'illustration', 'diagram', 'paper', 'print'];
const slides = [...scenes, scenes[0]];

export function WorkspaceCover({ role }: { role: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState(0);
  const [interacted, setInteracted] = useState(false);

  function goTo(index: number) {
    const rail = frame.current;
    if (rail) rail.scrollTo({ left: rail.clientWidth * index });
  }

  useEffect(() => {
    const rail = frame.current!;
    function finishScroll() {
      const index = Math.round(rail.scrollLeft / rail.clientWidth);
      if (index === scenes.length) rail.scrollTo({ left: 0, behavior: 'instant' });
      setSlide(index % scenes.length);
    }
    rail.addEventListener('scrollend', finishScroll);
    return () => rail.removeEventListener('scrollend', finishScroll);
  }, []);

  useEffect(() => {
    if (interacted) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) goTo(slide + 1);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [slide, interacted]);

  return <section className="workspace-cover" aria-label={role + ' workspace artwork'}
    onPointerDown={() => setInteracted(true)} onFocus={() => setInteracted(true)} onWheel={() => setInteracted(true)}>
    <h2>{role} workspace</h2>
    <div className="workspace-frame" ref={frame} tabIndex={-1}>
      {slides.map((scene, index) => <img key={index} src={`/brands/workspaces/${role}-${scene}.webp`} alt="" draggable={false} />)}
    </div>
    <div className="workspace-controls" role="group" aria-label="Choose artwork">
      {scenes.map((scene, index) => <button key={scene} type="button" aria-label={`Show ${scene} artwork`}
        aria-current={index === slide ? 'true' : undefined} onClick={() => goTo(index)} />)}
    </div>
  </section>;
}
