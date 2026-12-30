// One question of a practice set (apps/web/src/screens/practice/Session.tsx Question): the stem, figure and tiles in
// the content webview; native inputs (number + unit, worked answer, label pickers, working) under it; a docked bar
// with Hint and Check. Once marked, the set screen docks the ResultPanel under it. The server marks; this screen only shows it.
import { AREA_ICON, type AttemptResponse, type HintResult, type MarkResult, type PracticeSessionView, type QuestionView, parseQuantity } from '@app/shared';
import { AnswerButton } from '@app/ui/native/motion';
import { useMutation } from '@tanstack/react-query';
import * as Browser from 'expo-web-browser';
import { haptic } from '@app/ui/native';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, type ScrollViewInstance, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../auth';
import { Content, type DocData } from '../content';
import { font, useTheme } from '../theme';
import { Button, Card, Champion, Icon, Pill, Sym, Title, Txt, enc, tap, useChampionId } from '../ui';
import { Dock } from './chrome';

/** Splits a trailing display equation off the stem: it shows in its own box under the question (as on the web). */
function splitStem(stem: string): { text: string; equation: string | null } {
  const m = stem.match(/\n*\s*\$\$([\s\S]+?)\$\$\s*$/);
  if (!m || m.index === 0) return { text: stem, equation: null };
  return { text: stem.slice(0, m.index).trim(), equation: `$${m[1].trim()}$` };
}

const notify = (ok: boolean) => haptic(ok ? 'success' : 'error');

export function Question({
  sessionId,
  question,
  reason,
  hintsLeft,
  initialHints,
  result,
  onAnswered,
  top,
}: {
  sessionId: string;
  question: QuestionView;
  reason: PracticeSessionView['reason'];
  hintsLeft: number;
  initialHints: string[];
  result: MarkResult | null;
  onAnswered: (r: MarkResult, hints: string[]) => void;
  /** The set's top bar, given the hint pill for its right end (gen.py practice()). */
  top: (right: ReactNode) => ReactNode;
}) {
  const { c, dark } = useTheme();
  const champion = useChampionId();
  const scroll = useRef<ScrollViewInstance>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [labels, setLabels] = useState<number[]>(() => Array.from({ length: question.markers ?? 0 }, () => -1));
  const [value, setValue] = useState('');
  const [working, setWorking] = useState('');
  const [showWorking, setShowWorking] = useState(question.kind === 'worked');
  const [hints, setHints] = useState(initialHints);
  const [left, setLeft] = useState(hintsLeft);
  const started = useRef(Date.now());
  // One Question (and one webview) serves the whole set: a new question resets everything that belongs to the last one.
  const [shownId, setShownId] = useState(question.id);
  if (shownId !== question.id) {
    setShownId(question.id);
    setPick(null);
    setLabels(Array.from({ length: question.markers ?? 0 }, () => -1));
    setValue('');
    setWorking('');
    setShowWorking(question.kind === 'worked');
    setHints(initialHints);
    setLeft(hintsLeft);
  }
  // The page reports 'ready' once a question's doc is laid out; until then it stays hidden behind the spinner.
  const [ready, setReady] = useState('');

  // While the label sheet is open, the figure (the end of the question's page) sits just above it; on close the
  // question goes back to where it was.
  const { height: windowHeight } = useWindowDimensions();
  const scrollY = useRef(0);
  // The page's bottom inside the card, plus the card's top in the scroll content.
  const pageBottom = useRef(0);
  const cardTop = useRef(0);
  const beforeSheet = useRef<number | null>(null);
  const placeSheet = (sheetHeight: number | null) => {
    const s = scroll.current;
    if (!s) return;
    if (sheetHeight == null) {
      if (beforeSheet.current != null) s.scrollTo({ y: beforeSheet.current, animated: true });
      beforeSheet.current = null;
      return;
    }
    if (beforeSheet.current == null) beforeSheet.current = scrollY.current;
    s.measureInWindow((_x, top) => {
      const room = windowHeight - sheetHeight - top;
      // At large text the sheet takes most of the screen: its title names the part instead.
      if (room < 160) return;
      s.scrollTo({ y: Math.max(0, cardTop.current + pageBottom.current - room), animated: true });
    });
  };
  const tiles = question.options;
  const typed = question.kind === 'numeric' && !tiles ? parseQuantity(value) : null;

  const answer = useMutation({
    mutationFn: (response: AttemptResponse) =>
      api<MarkResult>(`/api/practice/sessions/${enc(sessionId)}/answer`, { body: { questionId: question.id, response, timeMs: Date.now() - started.current } }),
    onSuccess: (r, response) => {
      notify(r.correct);
      onAnswered(response.kind === 'label' && question.terms ? labelSteps(r, response.choices, question.terms) : r, hints);
    },
  });
  const hint = useMutation({
    mutationFn: () => api<HintResult>(`/api/practice/sessions/${enc(sessionId)}/hint`, { body: {} }),
    onSuccess: (h) => {
      setHints(h.hints);
      setLeft(h.hintsLeft);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 300);
    },
  });

  const canCheck = question.kind === 'worked' ? working.trim().length > 0 : question.kind === 'label' ? labels.every((l) => l >= 0) : tiles ? pick != null : !!typed;
  // `raw` is the field's own text on Return, which can fire before the last keystroke reaches state.
  const check = (raw = value) => {
    const number = question.kind === 'numeric' && !tiles ? parseQuantity(raw) : null;
    if (!(number || canCheck) || answer.isPending) return;
    const w = working.trim() ? working : undefined;
    if (question.kind === 'worked') answer.mutate({ kind: 'worked', working });
    else if (question.kind === 'label') answer.mutate({ kind: 'label', choices: labels, working: w });
    else if (tiles) answer.mutate({ kind: 'mcq', choice: pick!, working: w });
    else if (number) answer.mutate({ kind: 'numeric', value: number.value, unit: number.unit || undefined, raw, working: w });
  };
  useEffect(() => {
    started.current = Date.now();
    answer.reset();
    hint.reset();
    scroll.current?.scrollTo({ y: 0, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);
  const hintsAvailable = Math.min(left, question.hintsAvailable - hints.length);
  // Marked, but the result panel is still putting the feedback in: Check stays busy until the result arrives.
  const busy = answer.isPending || (answer.isSuccess && !result);

  const { text, equation } = splitStem(question.stem);
  const doc = useMemo<DocData>(
    () => ({
      kind: 'question',
      key: question.id,
      stem: text,
      marksShown: true,
      equation,
      figure: question.figure,
      tiles: tiles?.map((t, i) => ({ text: t, figure: question.optionFigures?.[i] })),
      hints,
      pick,
      marked: result ? { correctIndex: result.correctIndex } : null,
      disabled: !!result || busy,
    }),
    [text, equation, question, tiles, hints, pick, result, busy],
  );

  const toEnd = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 350);
  const input = { color: c.ink, fontFamily: font.regular, fontSize: 16, backgroundColor: c.surface, borderWidth: 2, borderRadius: 14, paddingHorizontal: 16 } as const;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      {top(
        <Pill
          onPress={!result && hintsAvailable > 0 && !hint.isPending ? () => hint.mutate() : undefined}
          label={result ? `${left} ${left === 1 ? 'hint' : 'hints'} left in this set` : hintsAvailable > 0 ? `Hint, ${left} left in this set` : 'No more hints for this question'}
          style={{ height: 44, opacity: !result && hintsAvailable <= 0 ? 0.5 : 1 }}
        >
          <Icon name="lightbulb" size={21} color={hintsAvailable > 0 && !result ? 'streak' : 'muted'} />
          <Txt size={15} weight="bold" style={{ fontVariant: ['tabular-nums'] }}>{left}</Txt>
        </Pill>,
      )}
      <ScrollView ref={scroll} onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 32, gap: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {/* The champion reacts to the answer; the verdict is its speech bubble (gen.py practice()). */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', minHeight: 116, marginBottom: -12, marginTop: -8 }}>
          <Champion id={champion} pose={result ? (result.correct ? 'finish' : 'idle') : 'think'} width={124} height={124} />
          {result && (
            <View accessibilityLiveRegion="polite" style={{ marginLeft: 4, marginBottom: 48, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, borderBottomLeftRadius: 5, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface }}>
              <Title size={24} color={result.correct ? 'ink' : 'weak'}>{result.correct ? 'Correct' : 'Not quite'}</Title>
            </View>
          )}
        </View>
        <View onLayout={(e) => (cardTop.current = e.nativeEvent.layout.y)}>
        <Card hero style={{ gap: 16, paddingTop: 16, paddingBottom: 18 }}>
        <View style={{ gap: 6 }}>
          {reason?.text ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {reason.icon ? <Icon name={reason.icon} size={16} /> : null}
              <Txt size={13} color="muted" style={{ flexShrink: 1 }}>{reason.text}</Txt>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name={AREA_ICON[question.area]} size={18} />
            <Txt size={13} weight="semibold" color="muted" style={{ flexShrink: 1 }}>
              {question.courseName}, {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
            </Txt>
          </View>
        </View>

        <View onLayout={(e) => (pageBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          <Content doc={doc} onPick={(i) => (tap(), setPick(i))} onReady={setReady} hidden={ready !== question.id} minHeight={160} area={question.area} />
        </View>

        {/* Keyed: the inputs (and their focus) start fresh with each question. */}
        <View key={question.id} style={{ gap: 16 }}>
          {question.kind === 'label' && question.terms && <LabelPicker terms={question.terms} labels={labels} setLabels={setLabels} onSheet={placeSheet} result={result} disabled={!!result || busy} />}

          {question.kind === 'numeric' && !tiles && (
            <View style={{ gap: 8 }}>
              <Txt size={14} weight="semibold" color="ink2" nativeID="answer-label">
                Your answer{question.sigFigs ? <Txt size={14} color="muted"> to {question.sigFigs} significant figures</Txt> : null}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <TextInput
                  accessibilityLabelledBy="answer-label"
                  accessibilityLabel={`Your answer${question.unit ? ` in ${question.unit}` : ''}${question.sigFigs ? `, to ${question.sigFigs} significant figures` : ''}`}
                  value={value}
                  editable={!result}
                  onChangeText={setValue}
                  onFocus={toEnd}
                  onSubmitEditing={(e) => check(e.nativeEvent.text)}
                  keyboardType="numbers-and-punctuation"
                  returnKeyType="done"
                  autoCorrect={false}
                  spellCheck={false}
                  autoCapitalize="none"
                  placeholder="e.g. 2.1 or 3.5e-4"
                  placeholderTextColor={c.muted}
                  keyboardAppearance={dark ? 'dark' : 'light'}
                  style={[input, { flex: 1, minHeight: 52, borderColor: result ? (result.correct ? c.success : c.weakBg) : c.line }]}
                />
                {question.unit ? <Sym size={16} weight="semibold" color="ink2">{question.unit}</Sym> : null}
              </View>
              {value.trim() !== '' && !typed && (
                <Txt size={14} color="weak" accessibilityLiveRegion="polite">
                  Start with a number, like 0.25 or 2.5e-3.
                </Txt>
              )}
            </View>
          )}

          {question.kind !== 'worked' && !showWorking && !result && (
            <Pressable
              onPress={() => (setShowWorking(true), toEnd())}
              onPressIn={tap}
              accessibilityRole="button"
              style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.track : 'transparent' })}
            >
              <Icon name="edit_note" size={22} color="muted" />
              <Txt size={14} weight="semibold" color="ink2">{question.kind === 'label' ? 'Your notes' : 'Your working'}</Txt>
            </Pressable>
          )}

          {(showWorking || (result && working.trim())) && (
            <View style={{ gap: 8 }}>
              <Txt size={14} weight="semibold" color="ink2">
                {question.kind === 'worked' ? 'Your answer' : question.kind === 'label' ? 'Your notes' : 'Your working'}
              </Txt>
              {question.kind === 'worked' && !result && (
                <Txt size={13} color="ink2">
                  We may send your working to Anthropic in the US for AI marking. Leave out personal details.{' '}
                  <Txt size={13} weight="semibold" color="brandInk" accessibilityRole="link" onPress={() => void Browser.openBrowserAsync('https://stemina.com.au/privacy/#ai-marking-and-mina')}>
                    How to request a human review
                  </Txt>
                </Txt>
              )}
              <TextInput
                accessibilityLabel={question.kind === 'worked' ? 'Your answer' : question.kind === 'label' ? 'Your notes' : 'Your working'}
                value={working}
                editable={!result}
                onChangeText={setWorking}
                onFocus={toEnd}
                multiline
                autoCorrect={false}
                spellCheck={false}
                autoFocus={question.kind !== 'worked' && !result}
                placeholder={question.kind === 'worked' ? 'Show each step, with units.' : 'Optional, earns method marks'}
                placeholderTextColor={c.muted}
                keyboardAppearance={dark ? 'dark' : 'light'}
                style={[input, { minHeight: question.kind === 'worked' ? 150 : 96, paddingTop: 12, paddingBottom: 12, fontSize: 15, lineHeight: 22, textAlignVertical: 'top', borderColor: c.line }]}
              />
            </View>
          )}

          {answer.error && (
            <Txt size={14} color="weak" accessibilityRole="alert">{(answer.error as Error).message}</Txt>
          )}
          {hint.error && (
            <Txt size={14} color="weak" accessibilityRole="alert">{(hint.error as Error).message}</Txt>
          )}
        </View>
        </Card>
        </View>
      </ScrollView>

      {result ? null : (
        <Dock>
          <Button title="Check" onPress={() => check()} disabled={!canCheck} busy={busy} style={{ flex: 1 }} />
        </Dock>
      )}
    </KeyboardAvoidingView>
  );
}

/** Label the diagram: one native term picker per numbered marker on the figure. */
function LabelPicker({ terms, labels, setLabels, onSheet, result, disabled }: { terms: string[]; labels: number[]; setLabels: (l: number[]) => void; onSheet: (height: number | null) => void; result: MarkResult | null; disabled: boolean }) {
  const { c } = useTheme();
  const { fontScale } = useWindowDimensions();
  const badge = Math.round(32 * Math.max(1, fontScale));
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={{ gap: 10 }}>
      <Txt size={14} weight="semibold" color="ink2" accessibilityRole="header">Label each numbered part</Txt>
      {labels.map((l, i) => {
        const right = result?.correctLabels?.[i];
        const good = result != null && right === l;
        const bad = result != null && !good;
        return (
          <View key={i} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: badge, height: badge, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: good ? c.success : bad ? c.weakBg : c.brand }}>
                {good ? <Icon name="check" size={20} color="surface" /> : bad ? <Icon name="close" size={20} color="onBrand" /> : <Txt size={14} weight="bold" color="onBrand">{i + 1}</Txt>}
              </View>
              <Pressable
                onPress={() => setOpen(i)}
                onPressIn={tap}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`Part ${i + 1}: ${l >= 0 ? terms[l] : 'not chosen'}${good ? ', correct' : bad ? ', incorrect' : ''}`}
                accessibilityHint="Choose a term"
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 52,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: good ? c.success : bad ? c.weakBg : c.line,
                  backgroundColor: pressed ? c.track : c.surface,
                })}
              >
                {l >= 0 ? <Sym size={16} weight="medium" style={{ flex: 1 }}>{terms[l]}</Sym> : <Txt size={16} color="muted" style={{ flex: 1 }}>Choose…</Txt>}
                {!disabled && <Icon name="unfold_more" size={20} />}
              </Pressable>
            </View>
            {bad && right != null && (
              <Txt size={14} color="ink2" style={{ paddingLeft: badge + 12 }}>
                <Txt size={14} weight="semibold" color="ink2">Answer: </Txt>
                {terms[right]}
              </Txt>
            )}
          </View>
        );
      })}
      <TermSheet
        open={open}
        terms={terms}
        selected={open != null ? labels[open] : -1}
        badge={badge}
        onSized={onSheet}
        onClose={() => {
          setOpen(null);
          onSheet(null);
        }}
        onPick={(k) => {
          setLabels(labels.map((x, j) => (j === open ? k : x)));
          setOpen(null);
          onSheet(null);
        }}
      />
    </View>
  );
}

function TermSheet({
  open,
  terms,
  selected,
  badge,
  onSized,
  onClose,
  onPick,
}: {
  open: number | null;
  terms: string[];
  selected: number;
  badge: number;
  /** The sheet's laid-out height, so the question can keep the figure above it. */
  onSized: (height: number) => void;
  onClose: () => void;
  onPick: (k: number) => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const list = useRef<ScrollViewInstance>(null);
  return (
    // Sized to its terms (six fit without scrolling); at large text it grows to most of the screen and scrolls, with the
    // flashed scroll bar showing that more terms are below.
    <Modal visible={open != null} transparent animationType="slide" onRequestClose={onClose} onShow={() => list.current?.flashScrollIndicators()}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: c.scrim }} />
      <View onLayout={(e) => onSized(e.nativeEvent.layout.height)} style={{ maxHeight: height * 0.85, backgroundColor: c.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1, borderColor: c.line, paddingBottom: insets.bottom + 8 }}>
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <View style={{ width: 36, height: 5, borderRadius: 999, backgroundColor: c.lineStrong }} />
        </View>
        {/* The same numbered badge as the marker on the figure and the row that opened the sheet. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: badge, height: badge, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brand }}>
            <Txt size={14} weight="bold" color="onBrand">{(open ?? 0) + 1}</Txt>
          </View>
          <Txt size={16} weight="semibold" accessibilityRole="header" style={{ flex: 1 }}>
            Part {(open ?? 0) + 1}
          </Txt>
        </View>
        <ScrollView ref={list} contentContainerStyle={{ paddingHorizontal: 12 }}>
          {terms.map((t, k) => (
            // One row per term, with a rule, so a term that wraps still reads as one.
            <Pressable
              key={k}
              onPress={() => onPick(k)}
              onPressIn={tap}
              accessibilityRole="button"
              accessibilityState={{ selected: k === selected }}
              style={({ pressed }) => ({
                minHeight: 52,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingHorizontal: 12,
                paddingVertical: 12,
                borderTopWidth: k ? 1 : 0,
                borderTopColor: c.line,
                backgroundColor: pressed || k === selected ? c.selected : 'transparent',
              })}
            >
              <Sym size={16} weight={k === selected ? 'semibold' : 'regular'} style={{ flex: 1 }}>{t}</Sym>
              {k === selected && <Icon name="check" size={22} color="brandInk" />}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The docked bar after Check: verdict, marks, feedback and marking (webview), worked solution, Next. The set screen
 *  mounts it once, hidden, when the set opens, so its webview is already running when the first answer comes back:
 *  a new webview takes about 3 s to start. `doc` changes per answer; `onReady` says when that doc is laid out. */
export function ResultPanel({
  result: r,
  doc,
  onReady,
  last,
  finishing,
  onNext,
}: {
  /** Null while hidden. */
  result: MarkResult | null;
  doc: DocData;
  onReady: (key: string) => void;
  last: boolean;
  finishing: boolean;
  onNext: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const y = useSharedValue(height);
  const list = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    y.value = r ? withTiming(0, { duration: 240 }) : height;
    // Long feedback (or large text) scrolls inside the panel: show that it does.
    if (r) list.current?.flashScrollIndicators();
  }, [r, y, height]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const tone = r ? (r.correct ? c.success : c.weakBg) : c.line;
  return (
    // Hidden: no height, but the webview inside keeps its own size, so it loads and lays out.
    <View pointerEvents={r ? 'auto' : 'none'} accessibilityElementsHidden={!r} importantForAccessibility={r ? 'auto' : 'no-hide-descendants'} style={r ? undefined : { height: 0, overflow: 'hidden' }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[{ backgroundColor: r?.correct ? c.successBg : c.weakPanel, paddingTop: 16, paddingBottom: Math.max(insets.bottom, 14), gap: 12 }, slide]}
      >
        {/* The verdict itself is the champion's bubble above; this header carries it for VoiceOver with the marks. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 }}>
          <View style={{ width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: tone }}>
            <Icon name={r?.correct ? 'check' : 'close'} size={26} color="bg" />
          </View>
          <Txt size={18} weight="bold" color={r?.correct ? 'success' : 'weak'} accessibilityRole="header" style={{ flex: 1 }}
            accessibilityLabel={r ? `${r.correct ? 'Correct' : 'Not quite'}, ${r.marksAwarded} of ${r.marksTotal} ${r.marksTotal === 1 ? 'mark' : 'marks'}` : undefined}>
            {r ? `${r.marksAwarded}/${r.marksTotal} ${r.marksTotal === 1 ? 'mark' : 'marks'}` : ''}
          </Txt>
          {r && r.xp > 0 ? <Title size={21} color="success" header={false}>+{r.xp} XP</Title> : null}
        </View>
        <ScrollView ref={list} style={{ maxHeight: height * 0.4, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 18 }}>
          <Content doc={doc} onReady={onReady} minHeight={48} />
        </ScrollView>
        <View style={{ paddingHorizontal: 18 }}>
          <AnswerButton state={!r ? 'idle' : r.correct ? 'correct' : 'wrong'} title={last ? 'See results' : 'Next question'} onPress={onNext} busy={finishing} />
        </View>
      </Animated.View>
    </View>
  );
}

/** A label answer's marking lines name what the learner chose, and the answer under a wrong one, as the web's picker
 *  does: the server's lines name only the right term, which read as "wrong" next to a cross. One line per marker only. */
function labelSteps(r: MarkResult, choices: number[], terms: string[]): MarkResult {
  if (!r.correctLabels || r.steps.length !== choices.length) return r;
  const term = (k: number) => (k >= 0 ? terms[k] : 'not chosen');
  return {
    ...r,
    steps: r.steps.map((s, i) => ({ ...s, text: s.awarded >= s.marks ? `${i + 1}: ${term(choices[i])}` : `${i + 1}: ${term(choices[i])}. Answer: ${term(r.correctLabels![i])}` })),
  };
}

/** The result panel's webview doc for one answer. The champion's bubble already says "Correct" or "Not quite", so the
 *  feedback drops that leading word and opens with the explanation. After a wrong answer the answer gets its own line,
 *  except where the green tile already shows it or a worked question's model answer is the working itself. */
export const feedbackDoc = (r: MarkResult, key: string, kind: QuestionView['kind']): DocData => ({
  kind: 'feedback',
  key,
  feedback: r.feedback.trim().replace(/^(correct|not quite)[.!]?\s*/i, ''),
  // A tile or number question's one step, "Correct answer", only repeats the panel's verdict.
  steps: r.steps.filter((s) => s.text !== 'Correct answer'),
  notes: r.notes,
  answer: r.correct || r.correctIndex != null || kind === 'worked' || /^see (the )?working/i.test(r.correctAnswer.trim()) ? null : r.correctAnswer,
  solution: r.correct ? null : r.solution,
});
