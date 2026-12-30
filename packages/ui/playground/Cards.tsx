import { useState } from 'react';
import { cards, useSpring } from '../src/motion';
import { Button, Icon } from '../src/web';
import { CardFan, CardStack, ChoiceCards, CompareSlider, DealIn, EditionCard, ExpandCard, FlipCard, play, RegroupList, RevealCard, SceneView, TiltCard, TiltScene, useStill } from '../src/web/motion';
import { Folders } from './Counting';
import { Print, type Edition } from './Prints';
import { sample, type Collection } from './example';

const prints: Edition[] = ['Orbit', 'Echo', 'Wave'];
const series = ['First light', 'Warm air', 'Moon lake', 'Long days', 'Red hills', 'Midnight', 'Pastel sky'];
const viewOf = (i: number) => cards.VIEWS[i % cards.VIEWS.length];
/** A picture that fills its card. */
const Picture = ({ view, h = 180, grade = 1, low }: { view: cards.View; h?: number; grade?: number; low?: boolean }) =>
  <div className={'grid h-full w-full overflow-hidden ' + (low ? 'items-end' : 'place-items-center')}><SceneView scene={cards.scenery(view, h)} frame={{ v: 1 - grade }} className="block w-full" /></div>;

function Fan({ layout }: { layout: cards.FanLayout }) {
  return <CardFan label="Landscapes" items={series} layout={layout} caption={item => item}
    render={item => <div className="pg-poster"><Picture view={viewOf(series.indexOf(item))} h={cards.FAN[layout].h} /><strong>{item}</strong></div>} />;
}
function Editions() {
  return <div className="pg-editions">
    {(['Alloy','Pearl','Pulse'] as const).map((title, index) => <EditionCard key={title} title={title} note={['Reflected light','Soft diffusion','Phase shift'][index]}
      mark={'0' + (index + 1)} finish={(['graphite', 'pearl', 'night'] as const)[index]} art={<Print title={title} cover />} />)}
  </div>;
}
function PhotoCard() {
  return <div className="pg-center"><div style={{ width: 260 }}>
    <TiltCard bare><TiltScene scene={cards.photoCard} frame={{ text: 'Order of light' }} /></TiltCard>
  </div></div>;
}
function Pass() {
  const still = useStill();
  const [kept, keep] = useState(false);
  const k = useSpring(kept ? 1 : 0, still, { stiffness: 240, damping: 16 });
  return <div className="pg-center">
    <button type="button" aria-pressed={kept} aria-label="Collect the Prism Pass" onClick={() => { if (!kept) play(cards.pass.sound); keep(!kept); }}
      className="cursor-pointer rounded-24 outline-offset-4 outline-brand-ink focus-visible:outline-3">
      <TiltCard bare className="rounded-24"><TiltScene scene={cards.pass} frame={{ v2: k.v }} /></TiltCard>
    </button>
  </div>;
}
function Story() {
  return <ExpandCard title="After sunset" meta="Photo essay · 6 min" cover={<Picture view="ridge" h={150} low />}>
    <p className="text-14 leading-relaxed text-ink-2">Late in the day the shadows reach the water. A last streak of light catches the ridge, and the lake turns the colour of the sky.</p>
  </ExpandCard>;
}
function Reveal() {
  return <RevealCard bare label="Reveal the photo" cover={<Picture view="dusk" h={190} />}>
    <SceneView scene={cards.placard} frame={{ text: 'SUNSET' }} className="block w-full" />
  </RevealCard>;
}
function Deals() {
  const [run, set] = useState(0);
  return <div className="pg-stack">
    <DealIn deal={run}>{[0, 1, 2, 3, 4, 5].map((i) => <div className="pg-tile" key={i}><Picture view={viewOf(i)} h={110} /></div>)}</DealIn>
    <Button size="sm" variant="secondary" onClick={() => set(run + 1)}>Deal again</Button>
  </div>;
}
function Plans() {
  const [value, set] = useState('1');
  return <ChoiceCards glass value={value} onChange={set} label="Plan" options={['Solo', 'Duo', 'Team'].map((label, i) =>
    ({ value: String(i), label, content: <><Icon name={['person', 'group', 'groups'][i]} className="text-24" /><b className="text-20">{['$5', '$9', '$20'][i]}</b></> }))} />;
}
function Saved() {
  const [saved, set] = useState([series[2]]);
  const [filter, show] = useState('All');
  const visible = series.slice(0, 4).filter(t => filter === 'All' || saved.includes(t));
  return <div className="pg-stack">
    <ChoiceCards label="Filter" options={['All', 'Saved'].map(label => ({ label, value: label }))} value={filter} onChange={show} />
    <RegroupList items={visible} label="Posters" keyOf={item => item} render={item => {
      const on = saved.includes(item);
      return <button type="button" className="pg-favourite" aria-pressed={on} onClick={() => set(on ? saved.filter(v => v !== item) : [...saved, item])}>
        <span className="pg-thumb"><Picture view={viewOf(series.indexOf(item))} h={40} /></span>{item}<Icon name="favorite" className={on ? 'text-20 text-brand-ink' : 'text-20 ms-outline'} />
      </button>;
    }} />
    {!visible.length && <p>Nothing saved</p>}
  </div>;
}
function Schedule() {
  const [at, set] = useState(0);
  return <div className="pg-stack">
    <CardFan label="Choose a task" layout="arc" items={['Sketch', 'Print', 'Read', 'Write', 'Edit']}
      caption={item => <button type="button" className="pg-tag" onClick={() => set(item.length * 5)}>{item} · Set timer</button>}
      render={(item, focus) => <div className="pg-task" data-focus={focus}><Icon name={focus ? 'check_circle' : 'timer'} className="text-28" />{item}</div>} />
    <p className="pg-tag pg-note" aria-live="polite">{at ? at + ' minutes selected' : 'Pick a focus session'}</p>
  </div>;
}

export const cardExamples: Collection = {
  Cards: [
    sample('deck', 'Pull-out folders', <Folders tasks />, 'Swipe to switch projects. Check a task to update progress.', undefined, true),
    sample('03-rm17-02 16-geo-card 23-card-swap', 'Swipe stack', <div className="pg-swipe"><CardStack flush label="Prints" items={prints} render={title => <Print title={title} />} /></div>, 'Throw the top card', cards.stages.velvet),
    sample('23-card-tech', 'Light studies', <Editions />, 'Move across each print to tilt it', cards.stages.studio, true),
    sample('03-rm17-01', 'Photo card', <PhotoCard />, 'Move across the card', cards.stages.cream),
    sample('21-diffuse-pass', 'Prism pass', <Pass />, 'Tilt it, then tap to collect', cards.stages.haze),
    sample('03-rm17-03 05-rm24-02 25-tool-motion 20-brut-article', 'Shared expansion', <Story />, 'Tap to open', cards.stages.desk),
    sample('03-rm17-04 20-brut-peel 20-brut-scan', 'Edge reveal', <Reveal />, 'Hover or tap', cards.stages.concrete),
    sample('07-rm09-04', 'Compare', <CompareSlider label="Compare the raw and graded photo" beforeLabel="Raw" afterLabel="Graded" before={<Picture view="coast" h={200} grade={0} />} after={<Picture view="coast" h={200} />} />, 'Drag the divider', cards.stages.darkroom),
    sample('23-card-pricing 32-glow-motifs', 'Plan selection', <Plans />, '', cards.stages.cobalt),
    sample('20-brut-flip 14-card-toss', 'Postcard', <FlipCard bare label="Postcard" front={<SceneView scene={cards.postcardFront} className="block w-full" />} back={<SceneView scene={cards.postcardBack} className="block w-full" />} />, 'Tap to flip', cards.stages.oak),
    sample('15-watch-list', 'Watchlist', <Saved />, '', cards.stages.cinema),
  ],
  Galleries: [
    sample('23-card-arc', 'Arc', <Fan layout="arc" />, 'Drag to browse', cards.stages.gallery, true),
    sample('23-card-ring', 'Rotating gallery', <Fan layout="ring" />, 'Drag around the ring', cards.stages.ember),
    sample('23-card-spotlight', 'Spotlight', <Fan layout="spotlight" />, '', cards.stages.spot),
    sample('04-rm23-02', 'Focus tasks', <Schedule />, '', cards.stages.cork),
    sample('14-card-deal 15-cinema-gallery 15-six-controls-intro 20-brut-deal', 'Dealing cards', <Deals />, '', cards.stages.felt),
    sample('25-tool-lenis', 'Scroll gallery', <div className="pg-scroll-art" tabIndex={0} aria-label="Photos">{cards.VIEWS.map(view => <Picture view={view} h={215} key={view} />)}</div>, 'Scroll to snap', cards.stages.screen),
  ],
};
