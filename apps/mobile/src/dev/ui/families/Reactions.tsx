import { useState } from 'react';
import { reactions } from '@app/ui/motion';
import { Rating, Reaction } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** A like toggle with a count, as a screen would keep it. */
function Toggle({ look, label = 'Like', start }: { look?: reactions.ReactionLook; label?: string; start?: number }) {
  const [s, set] = useState({ on: false, n: start });
  return <Reaction look={look} style={{ alignSelf: 'center' }} size={look?.showsCount ? undefined : 120} label={label} pressed={s.on} count={s.n} onPress={() => set(({ on, n }) => ({ on: !on, n: n === undefined ? n : n + (on ? -1 : 1) }))} />;
}

export default function Reactions() {
  const [claps, setClaps] = useState(201);
  const [rate, setRate] = useState(3);
  return (
    <Family name="Reactions">
      <Demo name="reactions.like" use="Like. The default." stage={reactions.like.stage}><Toggle start={76} /></Demo>
      <Demo name="reactions.jelly" use="A playful like." stage={reactions.jelly.stage}><Toggle look={reactions.jelly} start={996} /></Demo>
      <Demo name="reactions.pixel" use="Game screens." stage={reactions.pixel.stage}><Toggle look={reactions.pixel} start={96} /></Demo>
      <Demo name="reactions.paw" use="A like from the companion." stage={reactions.paw.stage}><Toggle look={reactions.paw} start={607} /></Demo>
      <Demo name="reactions.circuit" use="Physics: current lights the heart." stage={reactions.circuit.stage}><Toggle look={reactions.circuit} start={517} /></Demo>
      <Demo name="reactions.flip" use="Big counts." stage={reactions.flip.stage}><Toggle look={reactions.flip} start={9999} /></Demo>
      <Demo name="reactions.flask" use="Chemistry: a drop fills the flask." stage={reactions.flask.stage}><Toggle look={reactions.flask} start={96} /></Demo>
      <Demo name="reactions.spring" use="Thumbs up." stage={reactions.spring.stage}><Toggle look={reactions.spring} label="Thumbs up" start={12} /></Demo>
      <Demo name="reactions.arrow" use="Hold to aim, let go to like." stage={reactions.arrow.stage}><Toggle look={reactions.arrow} start={76} /></Demo>
      <Demo name="reactions.beads" use="Atoms gather into a heart." stage={reactions.beads.stage}><Toggle look={reactions.beads} start={85} /></Demo>
      <Demo name="reactions.stream" use="Hold to keep adding." stage={reactions.stream.stage}>
        <Reaction look={reactions.stream} style={{ alignSelf: 'center' }} label="Cheer" repeat pressed={claps > 201} count={claps} onPress={() => setClaps((n) => n + 1)} />
      </Demo>
      <Demo name="reactions.favourite" use="Favourite, must see." stage={reactions.favourite.stage}><Toggle look={reactions.favourite} label="Favourite" /></Demo>
      <Demo name="reactions.bookmark" use="Save for later." stage={reactions.bookmark.stage}><Toggle look={reactions.bookmark} label="Save" /></Demo>
      <Demo name="Rating" use="Tap to rate." stage={reactions.favourite.stage}><Rating label="Rate this lesson" value={rate} onChange={setRate} /></Demo>
    </Family>
  );
}
