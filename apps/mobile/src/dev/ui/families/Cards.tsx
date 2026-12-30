import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { cards, useSpring } from '@app/ui/motion';
import { DARK } from '@app/ui/tokens';
import { Icon, IconButton, Txt, useTheme } from '@app/ui/native';
import { CardFan, CardStack, ChoiceCards, CompareSlider, DealIn, ExpandCard, FlipCard, RegroupList, RevealCard, SceneView, TiltCard, TiltLayer, TiltScene } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const PORTRAIT: Record<string, number> = {
  platypus: require('../../../../../web/public/assets/comp-platypus-portrait.webp'),
  koala: require('../../../../../web/public/assets/comp-koala-portrait.webp'),
  quokka: require('../../../../../web/public/assets/comp-quokka-portrait.webp'),
  echidna: require('../../../../../web/public/assets/comp-echidna-portrait.webp'),
  kangaroo: require('../../../../../web/public/assets/comp-kangaroo-portrait.webp'),
  wombat: require('../../../../../web/public/assets/comp-wombat-portrait.webp'),
  kookaburra: require('../../../../../web/public/assets/comp-kookaburra-portrait.webp'),
  penguin: require('../../../../../web/public/assets/comp-penguin-portrait.webp'),
};
const PIC = {
  chemistry: require('../../../../../web/public/assets/world-chemistry.png'),
  physics: require('../../../../../web/public/assets/world-physics.png'),
  idle: require('../../../../../web/public/assets/comp-platypus-idle.webp'),
  think: require('../../../../../web/public/assets/comp-koala-think.webp'),
  victory: require('../../../../../web/public/assets/comp-koala-victory.webp'),
};
const TONE = { metal: DARK.bannerPhysics, nonmetal: DARK.bannerChemistry, noble: DARK.bannerMaths, alkali: DARK.bannerBiology };
type Element = { z: number; sym: string; name: string; kind: keyof typeof TONE };
const ELEMENTS: Element[] = [
  { z: 1, sym: 'H', name: 'Hydrogen', kind: 'nonmetal' }, { z: 2, sym: 'He', name: 'Helium', kind: 'noble' }, { z: 3, sym: 'Li', name: 'Lithium', kind: 'alkali' },
  { z: 6, sym: 'C', name: 'Carbon', kind: 'nonmetal' }, { z: 8, sym: 'O', name: 'Oxygen', kind: 'nonmetal' }, { z: 11, sym: 'Na', name: 'Sodium', kind: 'alkali' },
  { z: 26, sym: 'Fe', name: 'Iron', kind: 'metal' }, { z: 29, sym: 'Cu', name: 'Copper', kind: 'metal' }, { z: 10, sym: 'Ne', name: 'Neon', kind: 'noble' },
];
const MISTAKES = [
  { q: 'What colour is copper(II) sulfate solution?', said: 'Green', answer: 'Blue' },
  { q: 'Which unit measures force?', said: 'Joule', answer: 'Newton' },
  { q: 'What forms when sodium reacts with water?', said: 'Sodium oxide', answer: 'Sodium hydroxide and hydrogen' },
  { q: 'Which particle has no charge?', said: 'Proton', answer: 'Neutron' },
];
const white = (text: string, size: number, display?: boolean) => <Txt size={size} weight="bold" display={display} style={{ color: DARK.onBanner }}>{text}</Txt>;
const big = (e: Element) => (
  <View style={{ flex: 1, padding: 10, justifyContent: 'space-between', backgroundColor: TONE[e.kind] }}>
    {white(String(e.z), 13)}
    <View style={{ alignItems: 'center' }}>{white(e.sym, 30, true)}</View>
    <View style={{ alignItems: 'center' }}>{white(e.name, 12)}</View>
  </View>
);
const portrait = (name: string) => <Image source={PORTRAIT[name]} style={{ width: '100%', height: '100%' }} contentFit="cover" />;
const wide = { alignSelf: 'stretch' } as const;
const title = (s: string) => s[0].toUpperCase() + s.slice(1);

/** One fact of an opened card, in the colours of the place it stands on. */
function Fact({ text }: { text: string }) {
  const { c } = useTheme();
  return <View style={{ backgroundColor: c.track, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}><Txt size={14}>{text}</Txt></View>;
}
/** One row of the regrouping list. Its own component, so it takes the colours of the place it stands on. */
function ElementRow({ e, on, onSave }: { e: Element; on: boolean; onSave: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, borderRadius: 16, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface }}>
      <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: TONE[e.kind] }}>{white(e.sym, 16, true)}</View>
      <Txt size={14} weight="bold" style={{ flex: 1 }}>{e.name}{on ? <Txt size={12} weight="bold" color="brandInk">{'  Saved'}</Txt> : null}</Txt>
      <IconButton icon="favorite" tone="plain" label={`Save ${e.name}`} color={on ? 'brandInk' : 'muted'} onPress={onSave} />
    </View>
  );
}

export default function Cards() {
  const { c } = useTheme();
  // The companions' WebP pictures are animated: they hold still when the phone asks for reduced motion.
  const play = !useReducedMotion();
  const [kept, setKept] = useState(false);
  const receipt = useSpring(kept ? 1 : 0, !play, { stiffness: 240, damping: 16 });
  const [plan, setPlan] = useState('15');
  const [motif, setMotif] = useState('science');
  const [show, setShow] = useState('all');
  const [saved, setSaved] = useState<string[]>(['Cu']);
  const [deal, setDeal] = useState(0);
  const listed = ELEMENTS.slice(0, 7)
    .filter((e) => show === 'all' || (show === 'saved' ? saved.includes(e.sym) : e.kind === 'metal' || e.kind === 'alkali'))
    .sort((a, b) => Number(saved.includes(b.sym)) - Number(saved.includes(a.sym)));
  const names = Object.keys(PORTRAIT);
  return (
    <Family name="Cards">
      <Demo name="CardStack" use="Mistakes to go through: drag the top card away, or the arrows." stage={cards.stages.velvet}>
        <CardStack style={wide} items={MISTAKES} label="Mistakes" render={(m) => (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="error" size={16} color="weak" /><Txt size={13} weight="bold" color="weak">Mistake</Txt></View>
            <Txt size={16} weight="bold">{m.q}</Txt>
            <Txt size={14} color="ink2">You said <Txt size={14} color="ink2" style={{ textDecorationLine: 'line-through' }}>{m.said}</Txt></Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="check_circle" size={16} color="success" /><Txt size={14} weight="bold" color="success" style={{ flexShrink: 1 }}>{m.answer}</Txt></View>
          </View>
        )} />
      </Demo>
      <Demo name="CardFan arc" use="A focus gallery: drag, tap a card or the arrows." stage={cards.stages.gallery}>
        <CardFan style={wide} items={ELEMENTS} layout="arc" label="Elements" render={big} caption={(e) => e.name} />
      </Demo>
      <Demo name="CardFan ring" use="A ring that goes round." stage={cards.stages.ember}>
        <CardFan style={wide} items={names} layout="ring" label="Companions" render={portrait} caption={title} />
      </Demo>
      <Demo name="CardFan spotlight" use="One big card, its neighbours dimmed." stage={cards.stages.spot}>
        <CardFan style={wide} items={names} layout="spotlight" label="Companions" render={portrait} caption={title} />
      </Demo>
      <Demo name="ExpandCard" use="Grows into its detail; the picture is shared." stage={cards.stages.desk}>
        <View style={[wide, { gap: 10 }]}>
          <ExpandCard cover={<Image source={PIC.chemistry} style={{ width: '100%', height: '100%' }} contentFit="contain" />} title="Metal displacement" meta="Chemistry · 4 questions">
            <View style={{ gap: 6 }}>
              <Txt size={14} weight="bold">Fe + CuSO₄ → FeSO₄ + Cu</Txt>
              <Txt size={14} color="ink2">A more reactive metal pushes a less reactive one out of its salt. The blue fades and copper coats the iron.</Txt>
            </View>
          </ExpandCard>
          <ExpandCard cover={<Image source={PIC.physics} style={{ width: '100%', height: '100%' }} contentFit="contain" />} title="Momentum drill" meta="Physics · 3 sets">
            <View style={{ gap: 4 }}>
              {['Set 1 · Elastic collisions · 5 of 5', 'Set 2 · Impulse · 4 of 5', 'Set 3 · Explosions · not started'].map((s) => (
                <Fact key={s} text={s} />
              ))}
            </View>
          </ExpandCard>
        </View>
      </Demo>
      <Demo name="FlipCard bare" use="A postcard: both sides are drawn." stage={cards.stages.oak}>
        <FlipCard bare style={wide} label="Postcard" front={<SceneView scene={cards.postcardFront} />} back={<SceneView scene={cards.postcardBack} />} />
      </Demo>
      <Demo name="FlipCard" use="Two sides: a flashcard.">
        <FlipCard label="Sodium flashcard"
          front={<View style={{ height: 130, alignItems: 'center', justifyContent: 'center', gap: 4 }}><Txt size={48} display>Na</Txt><Txt size={13} color="muted">Tap to turn over</Txt></View>}
          back={<View style={{ flex: 1, justifyContent: 'center', gap: 4 }}><Txt size={20} weight="bold">Sodium</Txt><Txt size={14} color="ink2">Atomic number 11 · alkali metal</Txt><Txt size={14} color="ink2">Fizzes and melts into a ball on water.</Txt></View>} />
      </Demo>
      <Demo name="TiltScene · cards.photoCard" use="A printed photo card: the picture has depth as it leans." stage={cards.stages.cream}>
        <View style={{ width: 260 }}><TiltCard bare><TiltScene scene={cards.photoCard} frame={{ text: 'Order of light' }} /></TiltCard></View>
      </Demo>
      <Demo name="TiltScene · cards.pass" use="A holographic pass: tilt it, tap to collect." stage={cards.stages.haze}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: kept }} accessibilityLabel="Collect the Prism Pass" onPress={() => setKept(!kept)}>
          <TiltCard bare><TiltScene scene={cards.pass} frame={{ v2: receipt.v }} /></TiltCard>
        </Pressable>
      </Demo>
      <Demo name="TiltCard" use="A learner pass: layers float towards your finger.">
        <TiltCard style={{ height: 240, backgroundColor: DARK.bannerChemistry, borderColor: DARK.bannerChemistryEdge }}>
          <TiltLayer depth={0.3} style={{ position: 'absolute', left: 0, right: 0, top: 0 }}><SceneView scene={cards.orbits} /></TiltLayer>
          <TiltLayer depth={1} style={{ position: 'absolute', left: 0, right: 0, top: 20, alignItems: 'center' }}><Image source={PIC.idle} autoplay={play} style={{ width: 140, height: 140 }} /></TiltLayer>
          <TiltLayer depth={0.6} style={{ position: 'absolute', left: 18, right: 18, bottom: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>{white('LAB PASS', 12)}{white('Platypus', 20, true)}</View>
            {white('Level 12', 14)}
          </TiltLayer>
        </TiltCard>
      </Demo>
      <Demo name="RevealCard bare" use="A placard; the photo comes in from the side you touch." stage={cards.stages.concrete}>
        <RevealCard bare style={wide} label="Reveal the photo" cover={<SceneView scene={cards.scenery('dusk', 190)} />}>
          <SceneView scene={cards.placard} frame={{ text: 'SUNSET' }} />
        </RevealCard>
      </Demo>
      <Demo name="RevealCard" use="Tap: the cover comes in from the side you touch.">
        <RevealCard label="Show facts about iron"
          cover={<View style={{ flex: 1, justifyContent: 'flex-end', gap: 4, padding: 16, backgroundColor: DARK.bannerPhysics }}>{white('Fe · 26', 24, true)}<Txt size={14} style={{ color: DARK.onBanner }}>Magnetic. Rusts in moist air. The core of the Earth is mostly iron.</Txt></View>}>
          <View style={{ height: 180, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, backgroundColor: c.track }}>
            <Image source={PIC.physics} style={{ width: 100, height: 100 }} />
            <View><Txt size={36} display>Fe</Txt><Txt size={14} color="ink2">Iron</Txt></View>
          </View>
        </RevealCard>
      </Demo>
      <Demo name="CompareSlider" use="A reaction before and after: drag the handle.">
        <CompareSlider label="Before and after the reaction" before={<SceneView scene={cards.displacement} frame={{ v: 0 }} />} after={<SceneView scene={cards.displacement} frame={{ v: 1 }} />} />
      </Demo>
      <Demo name="CompareSlider scenery" use="The same photo raw and graded." stage={cards.stages.darkroom}>
        <CompareSlider style={wide} label="Raw and graded" beforeLabel="Raw" afterLabel="Graded" before={<SceneView scene={cards.scenery('coast', 190)} frame={{ v: 1 }} />} after={<SceneView scene={cards.scenery('coast', 190)} />} />
      </Demo>
      <Demo name="CompareSlider pictures" use="Any two pictures or views.">
        <CompareSlider label="Stuck and solved" beforeLabel="Stuck" afterLabel="Solved"
          before={<Image source={PIC.think} autoplay={play} style={{ height: 180, width: '100%', backgroundColor: c.track }} contentFit="contain" />}
          after={<Image source={PIC.victory} autoplay={play} style={{ height: 180, width: '100%', backgroundColor: c.selected }} contentFit="contain" />} />
      </Demo>
      <Demo name="ChoiceCards" use="Choices where the selection slides between cards." stage={cards.stages.cobalt}>
        <ChoiceCards glass style={wide} label="Session length" value={plan} onChange={setPlan} options={[
          { value: '5', label: 'Quick', content: <Txt size={24} display>5</Txt> },
          { value: '15', label: 'Steady', content: <Txt size={24} display>15</Txt> },
          { value: '30', label: 'Exam', content: <Txt size={24} display>30</Txt> },
        ]} />
      </Demo>
      <Demo name="ChoiceCards tiles" use="Option tiles with an icon.">
        <ChoiceCards label="Pattern" value={motif} onChange={setMotif} options={[
          { value: 'science', label: 'Flask', content: <Icon name="science" size={26} color="ink" /> },
          { value: 'orbit', label: 'Orbit', content: <Icon name="orbit" size={26} color="ink" /> },
          { value: 'light', label: 'Light', content: <Icon name="lightbulb" size={26} color="ink" /> },
          { value: 'bolt', label: 'Charge', content: <Icon name="bolt" size={26} color="ink" /> },
        ]} />
      </Demo>
      <Demo name="RegroupList" use="A list that regroups: filter it, or save a row." stage={cards.stages.cinema}>
        <View style={[wide, { gap: 10, minHeight: 198 }]}>
          <ChoiceCards label="Show" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'metal', label: 'Metals' }, { value: 'saved', label: 'Saved' }]} />
          <RegroupList label="Elements" items={listed} keyOf={(e) => e.sym} render={(e) => <ElementRow e={e} on={saved.includes(e.sym)} onSave={() => setSaved(saved.includes(e.sym) ? saved.filter((x) => x !== e.sym) : [...saved, e.sym])} />} />
          {listed.length === 0 ? <Txt size={14} color="muted">Nothing saved yet.</Txt> : null}
        </View>
      </Demo>
      <Demo name="DealIn" use="Cards dealt from a pile into a grid." stage={cards.stages.felt}>
        <View style={{ gap: 10, alignItems: 'center' }}>
          <DealIn deal={deal} style={{ alignSelf: 'stretch' }}>
            {ELEMENTS.slice(0, 6).map((e) => <View key={e.sym} style={{ aspectRatio: 0.8, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderBottomWidth: 4, borderColor: c.line }}><View style={{ flex: 1, borderRadius: 14, overflow: 'hidden' }}>{big(e)}</View></View>)}
          </DealIn>
          <IconButton icon="replay" label="Deal again" onPress={() => setDeal(deal + 1)} />
        </View>
      </Demo>
    </Family>
  );
}
