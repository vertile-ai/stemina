import { useRef, useState } from 'react';

type SkinFilmProps = { intro: string; loop: string; poster: string; className?: string; wideOnly?: boolean };

/** Keep the opening shot on top until the matching first frame of the loop is playing. */
export function SkinFilm({ intro, loop, poster, className, wideOnly }: SkinFilmProps) {
  const media = wideOnly ? '(min-width: 901px) and (prefers-reduced-motion: no-preference)' : '(prefers-reduced-motion: no-preference)';
  const idle = useRef<HTMLVideoElement>(null);
  const [looping, setLooping] = useState(false);
  return (
    <>
      <video ref={idle} aria-hidden className={className} muted loop playsInline preload="auto" poster={poster}
        onPlaying={() => setLooping(true)}>
        <source media={media} src={loop} type="video/mp4" />
      </video>
      {!looping && (
        <video aria-hidden className={className} muted autoPlay playsInline poster={poster}
          onEnded={() => idle.current?.play().catch(() => { /* Keep the last frame if playback is blocked. */ })}>
          <source media={media} src={intro} type="video/mp4" />
        </video>
      )}
    </>
  );
}
