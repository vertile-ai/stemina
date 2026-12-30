import { useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { notices, useOnce } from '@app/ui/motion';
import { Button, Txt, useTheme } from '@app/ui/native';
import { ConfirmDialog, Filed, Island, NoticeStack, Receipt, SceneView, SheetStage, Stage, type NoticeItem } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** The confirmation toast, played again on each tap. */
function Toast() {
  const [run, setRun] = useState(1);
  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <SceneView scene={notices.toast} frame={{ v: useOnce(run, 900, useReducedMotion()), text: 'Settings saved' }} width={280} />
      <Button size="sm" variant="secondary" title="Save again" onPress={() => setRun(run + 1)} />
    </View>
  );
}

const NEWS: Omit<NoticeItem, 'id'>[] = [
  { title: 'New comment', body: 'Ms Lee replied to your working', kind: 'comment' },
  { title: 'Quiz exported', body: 'Titration quiz, 12 questions', kind: 'saved' },
  { title: 'Storage almost full', body: '200 MB left', kind: 'warning' },
];

/** The page behind the sheet: three cards. */
const CARDS = ['#f0aa78', '#78b4dc', '#a0d296'].map((c) => ({ fill: { angle: 70, stops: ['#ffffff', c] } }));

export default function Notices() {
  const { c } = useTheme();
  const [items, setItems] = useState<NoticeItem[]>(() => NEWS.map((n, i) => ({ id: `start${i}`, ...n })));
  const [next, setNext] = useState(1);
  const add = () => {
    setItems((s) => [{ id: String(next), title: `Draft ${next} saved`, body: 'Swipe to dismiss', kind: 'saved' }, ...s]);
    setNext(next + 1);
  };
  const [island, setIsland] = useState(false);
  const [unread, setUnread] = useState(3);
  const [version, setVersion] = useState(4);
  const [receipt, setReceipt] = useState<{ id: number; title: string; body?: string } | null>({ id: 1, title: 'Notes saved', body: 'Version 4' });
  const [filed, setFiled] = useState(1);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <Family name="Notices">
      <Demo name="NoticeStack" stage={notices.stages.stack} screen="top" use="Toasts. Show all fans them out; swipe sideways to dismiss.">
        <Button size="sm" variant="secondary" title="Add a notice" onPress={add} style={{ marginBottom: 20 }} />
        <NoticeStack items={items} onDismiss={(id) => setItems((s) => s.filter((i) => i.id !== id))} />
      </Demo>
      <Demo name="Island" stage={notices.stages.island} screen="top" use="A status pill that grows into a card.">
        <Island title="Lab report synced" files={['Titration.pdf', 'Burette.jpg']} open={island} onOpenChange={setIsland}
          badge={<View style={{ borderRadius: 10, backgroundColor: c.brand, paddingHorizontal: 8 }}><Txt size={13} weight="bold" color="onBrand">{String(unread)}</Txt></View>}>
          <Txt size={14}>Titration lab, {unread < 3 ? 'marked by' : 'a new mark from'} Ms Lee.</Txt>
          <Button size="sm" title={unread < 3 ? 'Seen' : 'See marks'} disabled={unread < 3} onPress={() => setUnread(2)} style={{ alignSelf: 'flex-start' }} />
        </Island>
      </Demo>
      <Demo name="Receipt + notices.stamp" stage={notices.stages.receipt} use="Saved, with Undo.">
        <View style={{ alignSelf: 'stretch', height: 180, alignItems: 'center' }}>
          <Button size="sm" variant="secondary" title="Save my notes"
            onPress={() => { setVersion(version + 1); setReceipt({ id: (receipt?.id ?? 0) + 1, title: 'Notes saved', body: `Version ${version + 1}` }); }} />
          <Receipt notice={receipt} style={{ bottom: 0 }} onClose={() => setReceipt(null)}
            onUndo={receipt?.title === 'Notes saved' ? () => { setVersion(version - 1); setReceipt({ id: receipt.id + 1, title: 'Restored', body: `Back to version ${version - 1}` }); } : undefined} />
        </View>
      </Demo>
      <Demo name="Filed + notices.orbit" stage={notices.stages.filed} use="File several notices at once.">
        <Filed titles={['Quiz exported', 'New comment', 'Settings saved']} run={filed} />
        <Button size="sm" variant="secondary" title="File all" onPress={() => setFiled(filed + 1)} style={{ alignSelf: 'stretch', marginTop: 12 }} />
      </Demo>
      <Demo name="notices.toast" stage={notices.stages.toast} use="A short confirmation.">
        <Toast />
      </Demo>
      <Demo name="SheetStage" stage={notices.stages.sheet} use="A bottom sheet; the page steps back.">
        <Stage look={{ fill: '#ffffff' }} style={{ alignSelf: 'stretch', borderRadius: 16 }}>
        <SheetStage open={sheet} onClose={() => setSheet(false)} title="Practice settings"
          sheet={<View style={{ gap: 12, paddingTop: 8 }}>
            <Txt size={14} color="ink2">Pick how long each session runs.</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>{['10 min', '20 min', '30 min'].map((t) => <Button key={t} size="sm" variant="secondary" title={t} onPress={() => setSheet(false)} style={{ flex: 1 }} />)}</View>
          </View>}>
          <View style={{ gap: 12, padding: 16 }}>
            <Txt size={16} weight="bold">Stoichiometry</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {CARDS.map((look, i) => <Stage key={i} look={look} style={{ flex: 1, height: 64, borderRadius: 12 }} />)}
            </View>
            <Button size="sm" variant="secondary" title="Practice settings" onPress={() => setSheet(true)} />
          </View>
        </SheetStage>
        </Stage>
      </Demo>
      <Demo name="ConfirmDialog + notices.mark" stage={notices.stages.dialog} use="Ask, then show it is done.">
        <Button size="sm" variant="secondary" title="Reset progress" onPress={() => setConfirm(true)} />
        <ConfirmDialog open={confirm} title="Reset this topic?" body="Your answers in Acids and bases will be cleared." confirmLabel="Reset"
          doneTitle="Topic reset" onConfirm={() => {}} onClose={() => setConfirm(false)} />
      </Demo>
    </Family>
  );
}
