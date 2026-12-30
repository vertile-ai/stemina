// Levelling up, wherever the XP came from (a set, a match, a quest, a lesson): when the learner's refetched level is higher
// than the last one seen, atoms fly together into a molecule with the new level. It sits at the foot of the page for three seconds, clear
// of the XP a summary counts up at its top, takes no clicks and is announced once.
import type { Me } from '@app/shared';
import { Celebration } from '@app/ui/web/motion';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { meQuery } from './session';

export function LevelUp() {
  // Only listens to the screens' own requests for `me`; it never asks for it, so signed-out pages stay quiet.
  const { data: me } = useQuery<Me>({ ...meQuery, enabled: false });
  const seen = useRef<{ id: string; level: number } | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const id = me?.user.id;
  const now = me?.profile.level.level;
  useEffect(() => {
    if (!id || now === undefined) return;
    const last = seen.current;
    seen.current = { id, level: now };
    if (last && last.id === id && now > last.level) setLevel(now);
  }, [id, now]);
  useEffect(() => {
    if (level === null) return;
    const timer = setTimeout(() => setLevel(null), 3200);
    return () => clearTimeout(timer);
  }, [level]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 mx-auto max-w-[320px] sm:bottom-8">
      {level !== null && (
        <div className="rounded-16 border-2 border-b-4 border-line bg-surface p-4 text-center transition duration-200 motion-safe:starting:scale-90 motion-safe:starting:opacity-0">
          <Celebration play={level} n={level} text={String(level)} />
          <p className="mt-3 font-display text-24">Level up<span className="sr-only">, level {level}</span></p>
        </div>
      )}
    </div>
  );
}
