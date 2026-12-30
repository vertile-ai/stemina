import { useEffect, useState } from 'react';
import { players } from '@app/ui/motion';
import { Player } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** Stands in for the audio: the position moves once a second while playing and stops at the end. */
function Narration({ look, title, subtitle, duration, start }: { look: players.PlayerLook; title: string; subtitle: string; duration: number; start: number }) {
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(start);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setPosition((p) => {
      if (p + 1 >= duration) { setPlaying(false); return duration; }
      return p + 1;
    }), 1000);
    return () => clearInterval(id);
  }, [playing, duration]);
  return <Player look={look} title={title} subtitle={subtitle} playing={playing} position={position} duration={duration}
    onPlayingChange={(p) => { if (p && position >= duration) setPosition(0); setPlaying(p); }} onSeek={setPosition} />;
}

export default function Players() {
  return (
    <Family name="Players">
      <Demo name="players.bars" use="Narration. The default." stage={players.bars.stage}><Narration look={players.bars} title="Moles and molar mass" subtitle="Lesson 3 · read by Ms Lee" duration={184} start={52} /></Demo>
      <Demo name="players.disc" use="A story or a podcast." stage={players.disc.stage}><Narration look={players.disc} title="How Marie Curie found radium" subtitle="Science stories" duration={312} start={137} /></Demo>
      <Demo name="players.frost" use="A calm reading." stage={players.frost.stage}><Narration look={players.frost} title="The water cycle" subtitle="Earth science" duration={210} start={64} /></Demo>
      <Demo name="players.cover" use="An episode with cover art." stage={players.cover.stage}><Narration look={players.cover} title="Exam week, episode 4" subtitle="Study podcast" duration={420} start={90} /></Demo>
      <Demo name="players.thread" use="Calm listening, revision before sleep." stage={players.thread.stage}><Narration look={players.thread} title="Photosynthesis, slowly" subtitle="Revision walk" duration={240} start={80} /></Demo>
      <Demo name="players.projector" use="Recorded answers and old lectures." stage={players.projector.stage}><Narration look={players.projector} title="Your spoken answer" subtitle="Recorded today" duration={95} start={30} /></Demo>
    </Family>
  );
}
