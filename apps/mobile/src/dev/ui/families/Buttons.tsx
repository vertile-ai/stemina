import { useEffect, useState } from 'react';
import { buttons } from '@app/ui/motion';
import { Txt } from '@app/ui/native';
import { AddButton, AnswerButton, CheerButton, ClaimButton, ClearButton, ClipboardButton, DeleteButton, ExportButton, GlassButton, HoldButton, JoinButton, MagnetButton, PressButton, ShareButton, SlamButton, StartButton, ThemeButton } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** A done flag that resets itself, so each demo can be tried again. */
function useDone(ms = 2600) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), ms);
    return () => clearTimeout(t);
  }, [done, ms]);
  return [done, () => setDone(true)] as const;
}

const NEXT = { idle: 'correct', correct: 'wrong', wrong: 'idle' } as const;
const center = { alignSelf: 'center' } as const;

export default function Buttons() {
  const [answer, setAnswer] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [launch, onLaunch] = useDone();
  const [hold, onHold] = useDone();
  const [ring, onRing] = useDone();
  const [cheer, onCheer] = useDone();
  const [del, onDel] = useDone();
  const [clear, onClear] = useDone(4600);
  const [join, onJoin] = useDone();
  const [slam, onSlam] = useDone();
  const [exp, onExp] = useDone();
  const [copied, onCopied] = useDone();
  const [claimed, onClaimed] = useDone();
  const [added, setAdded] = useState(false);
  const [magnet, setMagnet] = useState(false);
  const [shared, setShared] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  return (
    <Family name="Buttons">
      <Demo name="AnswerButton" use="Check: slams down green when right, a small shake when wrong. Press to cycle.">
        <AnswerButton state={answer} title={answer === 'idle' ? 'Check' : answer === 'correct' ? 'Next question' : 'Got it'} onPress={() => setAnswer(NEXT[answer])} />
      </Demo>
      <Demo name="HoldButton · buttons.launch" use="Send: press and hold." stage={buttons.launch.stage}>
        <HoldButton look={buttons.launch} label={launch ? 'Sent' : 'Hold to send'} done={launch} onDone={onLaunch} ms={800} style={center} />
      </Demo>
      <Demo name="HoldButton · buttons.charge" use="Hand in: press and hold." stage={buttons.charge.stage}>
        <HoldButton label={hold ? 'Handed in' : 'Hold to hand in'} done={hold} onDone={onHold} ms={1100} style={center} />
      </Demo>
      <Demo name="HoldButton · buttons.ring" use="Daily check-in: press and hold." stage={buttons.ring.stage}>
        <HoldButton look={buttons.ring} label={ring ? 'Day 4' : 'Hold'} done={ring} onDone={onRing} ms={1200} style={center} />
      </Demo>
      <Demo name="CheerButton" use="Cheer a friend: tap three times." stage={buttons.balloon.stage}>
        <CheerButton label="Cheer" doneLabel="Cheered" done={cheer} onDone={onCheer} style={center} />
      </Demo>
      <Demo name="DeleteButton" use="Delete a draft." stage={buttons.shred.stage}><DeleteButton label="Delete draft" doneLabel="Deleted" done={del} onPress={onDel} style={center} /></Demo>
      <Demo name="ShareButton" use="Share: splits into its choices." stage={buttons.mercury.stage}>
        <ShareButton label="Share" options={['Copy link', 'Copy text', 'Save']} onPick={(i) => setShared(['Link copied', 'Text copied', 'Saved'][i])} style={center} />
        <Txt size={14} color="ink2" accessibilityLiveRegion="polite">{shared}</Txt>
      </Demo>
      <Demo name="ClearButton" use="Clear a history." stage={buttons.blackhole.stage}><ClearButton label="Clear" doneLabel="All clear" done={clear} onPress={onClear} style={center} /></Demo>
      <Demo name="JoinButton" use="Join a battle." stage={buttons.ticket.stage}><JoinButton label="Join" doneLabel="You're in" done={join} onPress={onJoin} style={center} /></Demo>
      <Demo name="SlamButton" use="Confirm with weight." stage={buttons.slam.stage}><SlamButton label="Go" doneLabel="Done" done={slam} onPress={onSlam} style={center} /></Demo>
      <Demo name="ExportButton" use="Export a picture." stage={buttons.exporter.stage}><ExportButton label="Export PNG" doneLabel="Exported" done={exp} onPress={onExp} style={center} /></Demo>
      <Demo name="AddButton" use="Add to a list; press again to remove." stage={buttons.addTick.stage}><AddButton label={added ? 'On your list' : 'Add to list'} added={added} onChange={setAdded} style={center} /></Demo>
      <Demo name="MagnetButton" use="Drag the cap; tap to attach." stage={buttons.magnet.stage}><MagnetButton label={magnet ? 'Attached' : 'Pull me'} on={magnet} onPress={() => setMagnet(!magnet)} style={center} /></Demo>
      <Demo name="GlassButton" use="Hold to magnify." stage={buttons.lens.stage}><GlassButton label="Press to zoom" style={center} /></Demo>
      <Demo name="ClaimButton" use="Claim a reward: teases three times, then stays." stage={buttons.claim.stage}>
        <ClaimButton label={claimed ? 'Yours!' : 'Claim'} done={claimed} onPress={onClaimed} style={center} />
      </Demo>
      <Demo name="ClipboardButton" use="Copy a code." stage={buttons.clipboard.stage}>
        {/* The gallery copies nothing (the app has no clipboard module); a real caller copies the code in onCopy. */}
        <ClipboardButton code="A7K3F2" label="Copy code A7K3F2" doneLabel="Copied" done={copied} onCopy={onCopied} style={center} />
      </Demo>
      <Demo name="ThemeButton" use="Switch between light and dark." stage={buttons.daynight.stage}><ThemeButton theme={theme} onPress={() => setTheme(theme === 'light' ? 'dark' : 'light')} style={center} /></Demo>
      {([['frost', 'Start'], ['mono', 'Start'], ['soft', 'Launch']] as const).map(([k, title]) => (
        <Demo key={k} name={`PressButton · buttons.${k}`} use="One press on a material." stage={buttons[k].stage}><PressButton look={buttons[k]} label={title} onPress={() => {}} style={center} /></Demo>
      ))}
      <Demo name="StartButton" use="The main call to action: leans to the finger."><StartButton title="Start practice" onPress={() => {}} /></Demo>
    </Family>
  );
}
