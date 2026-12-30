// Ask Mina: the tutor chat, as the web's AskMina (apps/web/src/screens/mina/AskMina.tsx). Every answer is typed
// blocks (POST /api/mina); the transcript is one content webview (src/content/Transcript.tsx) and the conversation
// lives in this screen's state, with no history list. Opened from Home with `ask`, which is sent once as the first turn.
import { DEFAULT_COMPANION_NAME, MINA_ERRORS, MINA_FILE_BYTES, minaLook, type MinaAnswerResult, type MinaTurn } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import * as Browser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '../auth';
import { Content, type MinaAction, type MinaItem, type MinaProgress } from '../content';
import { askMina, type Attachment } from '../mina/api';
import { useMe } from '../session';
import { font, useTheme } from '../theme';
import { Button, Companion, Icon, IconButton, REP_ART, Scene, Txt, enc, tap } from '../ui';

const STARTERS = ['Why doesn’t a catalyst change the yield?', 'How do I use the chain rule?', 'What should I study next?'];
const EMPTY: MinaProgress = { steps: {}, checks: {}, picks: {}, marking: {}, results: {}, errors: {} };
type Draft = { text: string; files: Attachment[] };
const emptyDraft: Draft = { text: '', files: [] };

export default function AskMina() {
  // ask: send once. draft: prefill only. attach=1: open the attach menu once (the Home composer's + button).
  const { ask: handedAsk, draft: handedDraft, attach: handedAttach } = useLocalSearchParams<{ ask?: string; draft?: string; attach?: string }>();
  const { c, look } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useMe();
  const name = me.profile.companionName || DEFAULT_COMPANION_NAME;
  const [items, setItems] = useState<MinaItem[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [balance, setBalance] = useState<number>();
  const [draft, setDraft] = useState<Draft>(() => (handedDraft ? { ...emptyDraft, text: handedDraft } : emptyDraft));
  const [progress, setProgress] = useState(EMPTY);
  const [fileError, setFileError] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const stop = useRef<AbortController | null>(null);

  const turn = useMutation({
    mutationFn: (d: Draft) => {
      const ctrl = new AbortController();
      stop.current = ctrl;
      // expo/fetch rejects a cancelled request with its own error, not an AbortError: name it so Stop shows no error.
      return askMina(d.text, conversationId, d.files, ctrl.signal).catch((e: Error) => {
        if (ctrl.signal.aborted) e.name = 'AbortError';
        throw e;
      });
    },
    onMutate: (d) => setItems((xs) => [...xs, { from: 'me', text: d.text, files: d.files.map((f) => f.name) }]),
    onError: (_e, d) => {
      setItems((xs) => xs.slice(0, -1));
      setDraft(d);
    },
    onSuccess: (t: MinaTurn) => {
      setConversationId(t.conversationId);
      setBalance(t.repBalance);
      setItems((xs) => [...xs, { from: 'mina', turn: t }]);
      if (t.repCost) for (const queryKey of [['me'], ['home']]) void qc.invalidateQueries({ queryKey });
    },
    onSettled: () => (stop.current = null),
  });
  const stopped = turn.error instanceof Error && turn.error.name === 'AbortError';
  const failed = turn.isError && !stopped ? turn.variables : undefined;
  const rep = balance ?? me.profile.repBalance;
  // Every answer uses REP: with none left, say so before the learner types and keep send off.
  const broke = rep === 0;
  const busy = turn.isPending || broke;

  // Read by the transcript's taps, which reach this screen through the webview (src/content/index.tsx keeps the
  // handler of the last doc change), so live values come through refs.
  const live = useRef<{ busy: boolean; send: (text: string, files?: Attachment[]) => boolean }>({ busy, send: () => false });
  const send = (text: string, files: Attachment[] = []) => {
    const t = text.trim();
    if ((!t && !files.length) || live.current.busy) return false;
    live.current.busy = true;
    turn.mutate({ text: t, files });
    return true;
  };
  live.current = { busy, send };

  // A question typed on Home is sent once as the first turn; clearing the param keeps a remount from sending it again.
  // It waits for the transcript page: a doc change before the webview is attached is lost and throws "Unable to find
  // the 'DomWebView' view".
  const [pageReady, setPageReady] = useState(false);
  const handed = useRef(false);
  useEffect(() => {
    if (handed.current || !handedAsk || !pageReady) return;
    handed.current = true;
    router.setParams({ ask: undefined });
    if (!send(handedAsk)) setDraft({ text: handedAsk, files: [] });
  });

  const mark = useMutation({
    mutationFn: (m: { key: string; id: string; choice: number }) => api<MinaAnswerResult>(`/api/mina/questions/${enc(m.id)}/answer`, { body: { choice: m.choice } }),
    onMutate: (m) => setProgress((p) => ({ ...p, marking: { ...p.marking, [m.key]: true }, errors: omit(p.errors, m.key) })),
    onSuccess: (r, m) => {
      setProgress((p) => ({ ...p, results: { ...p.results, [m.key]: r }, marking: omit(p.marking, m.key) }));
      // A bank question's answer moves the recommender: Home, the maps and Mina's chips refetch when next shown.
      for (const queryKey of [['home'], ['practice', 'mistakes'], ['map'], ['suggestions']]) void qc.invalidateQueries({ queryKey });
    },
    onError: (e, m) => setProgress((p) => ({ ...p, marking: omit(p.marking, m.key), errors: { ...p.errors, [m.key]: (e as Error).message } })),
  });

  const onMina = (a: MinaAction) => {
    if (a.a === 'step') setProgress((p) => ({ ...p, steps: { ...p.steps, [a.key]: (p.steps[a.key] ?? 1) + 1 } }));
    else if (a.a === 'pick') setProgress((p) => ({ ...p, picks: { ...p.picks, [a.key]: a.option } }));
    else if (a.a === 'mark') mark.mutate(a);
    else if (a.a === 'check') {
      if (live.current.send(a.text)) setProgress((p) => ({ ...p, checks: { ...p.checks, [a.key]: a.option } }));
    } else live.current.send(a.text);
  };
  const doc = useMemo(() => ({ kind: 'mina' as const, key: 'mina', items, progress, busy }), [items, progress, busy]);

  const addFiles = (picked: Attachment[]) => {
    const next = [...draft.files, ...picked];
    if (next.reduce((t, f) => t + f.size, 0) > MINA_FILE_BYTES) return setFileError('Attachments must total 4 MiB or less.');
    setFileError('');
    setDraft((d) => ({ ...d, files: next }));
  };
  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true });
    if (!r.canceled) addFiles(r.assets.map((x, i) => ({ uri: x.uri, name: x.fileName ?? `photo-${i + 1}.jpg`, type: x.mimeType ?? 'image/jpeg', size: x.fileSize ?? 0 })));
  };
  const pickFile = async () => {
    // What the server reads: images, PDF and plain text (apps/server/src/lib/mina-attachments.ts).
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf', 'text/*'], multiple: true, copyToCacheDirectory: true });
    if (!r.canceled) addFiles(r.assets.map((x) => ({ uri: x.uri, name: x.name, type: x.mimeType ?? 'application/octet-stream', size: x.size ?? 0 })));
  };
  const attach = () => {
    const options = ['Photo', 'File', 'Cancel'];
    const run = (i: number) => void (i === 0 ? pickPhoto() : i === 1 ? pickFile() : undefined);
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, run);
    else Alert.alert('Attach', undefined, [{ text: 'Photo', onPress: () => run(0) }, { text: 'File', onPress: () => run(1) }, { text: 'Cancel', style: 'cancel' }]);
  };

  useEffect(() => {
    if (handedAttach === '1') attach();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = !busy && (!!draft.text.trim() || draft.files.length > 0);
  const submit = () => {
    if (ready && send(draft.text, draft.files)) setDraft(emptyDraft);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {look === 'christmas' && !items.length && <Scene place="learn" />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6 }}>
        <IconButton icon="close" label={`Close ${name}`} onPress={() => router.back()} />
        <Companion id={minaLook(me.profile.equippedCompanionId)} motion="portrait" size={40} />
        <Txt display size={18} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>{name}</Txt>
        <View accessible accessibilityLabel={`${rep.toLocaleString()} REP`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, minHeight: 34, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, marginRight: 8 }}>
          <Image source={REP_ART} style={{ width: 16, height: 16 }} />
          <Txt size={14} weight="semibold">{rep.toLocaleString()}</Txt>
          <Txt size={13} weight="bold">REP</Txt>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 20 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          onContentSizeChange={() => (items.length || turn.isError) && scroll.current?.scrollToEnd({ animated: true })}>
          {items.length === 0 && (
            <View style={{ gap: 12, paddingTop: 8 }}>
              <Txt display size={22} accessibilityRole="header">What are you stuck on?</Txt>
              <Txt size={16} color="ink2">AI can make mistakes. Answers use REP.</Txt>
              <Txt size={14} color="ink2">
                Chats and files are saved and sent to Anthropic in the US. Leave out names and private details.{' '}
                <Txt size={14} weight="semibold" color="brandInk" accessibilityRole="link" onPress={() => void Browser.openBrowserAsync('https://stemina.com.au/privacy/#ai-marking-and-mina')}>What we send and keep</Txt>
              </Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                {STARTERS.map((s) => (
                  <Pressable key={s} disabled={busy} onPress={() => send(s)} onPressIn={tap} accessibilityRole="button"
                    style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: pressed ? c.surface : 'transparent', opacity: busy ? 0.5 : 1 })}>
                    <Txt size={14} weight="semibold">{s}</Txt>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          {/* Mounted from the start so its webview is running by the first answer. */}
          <Content doc={doc} onMina={onMina} onReady={() => setPageReady(true)} />
          {turn.isPending && (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Companion id={minaLook(me.profile.equippedCompanionId)} motion="portrait" size={32} />
              <Txt size={16} color="muted" style={{ flex: 1 }}>{name} is thinking…</Txt>
            </View>
          )}
          {failed ? (
            <MinaError error={turn.error} onRetry={() => send(failed.text, failed.files) && setDraft(emptyDraft)} />
          ) : (
            broke && <MinaError error={new ApiError(MINA_ERRORS.needsRep, 402)} />
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12) }}>
          <View style={{ gap: 8, borderRadius: 24, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: c.surface, padding: 12 }}>
            {draft.files.length > 0 && (
              <View accessibilityLabel="Attachments" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {draft.files.map((f, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', borderRadius: 12, backgroundColor: c.track, paddingLeft: 12 }}>
                    <Txt size={13} numberOfLines={1} style={{ flexShrink: 1 }}>{f.name}</Txt>
                    <IconButton tone="soft" icon="close" size={16} label={`Remove ${f.name}`} onPress={() => { setDraft((d) => ({ ...d, files: d.files.filter((_, j) => j !== i) })); setFileError(''); }} />
                  </View>
                ))}
              </View>
            )}
            <TextInput value={draft.text} onChangeText={(text) => setDraft((d) => ({ ...d, text }))} editable={!broke} multiline maxLength={500} autoCorrect={false} spellCheck={false}
              placeholder={`Message ${name}…`} placeholderTextColor={c.muted} accessibilityLabel={`Ask ${name}`}
              style={{ maxHeight: 160, minHeight: 44, paddingHorizontal: 4, color: c.ink, fontFamily: font.regular, fontSize: 16 }} />
            {!!fileError && <Txt size={13} color="weak" accessibilityRole="alert">{fileError}</Txt>}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable onPress={attach} onPressIn={tap} disabled={busy} accessibilityRole="button" accessibilityLabel="Attach files"
                style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.track : c.bg, opacity: busy ? 0.5 : 1 })}>
                <Txt size={24} lineHeight={28}>+</Txt>
              </Pressable>
              <View style={{ flex: 1 }} />
              {turn.isPending ? (
                <Pressable onPress={() => stop.current?.abort()} onPressIn={tap} accessibilityRole="button" accessibilityLabel="Stop"
                  style={{ width: 40, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink }}>
                  <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: c.bg }} />
                </Pressable>
              ) : (
                <Pressable onPress={submit} onPressIn={ready ? tap : undefined} disabled={!ready} accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !ready }}
                  style={{ width: 40, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? c.brand : c.track }}>
                  <Icon name="arrow_upward" size={22} color={ready ? 'onBrand' : 'muted'} />
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Why Mina did not answer, in the server's words: no REP (402) leads to Practice, a failed call offers Try again. */
function MinaError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const status = error instanceof ApiError ? error.status : 0;
  return (
    <View accessibilityRole="alert" style={{ gap: 10 }}>
      <Txt size={14} color="weak">{error instanceof Error ? error.message : String(error)}</Txt>
      {/* In a row the button sizes to its label; in this column it grew to the scroll view's height. */}
      <View style={{ flexDirection: 'row' }}>
      {status === 402 ? (
        <Button title="Practice" icon="quiz" variant="secondary" size="md" onPress={() => router.navigate('/learn')} />
      ) : (
        status !== 503 && onRetry && <Button title="Try again" icon="refresh" variant="secondary" size="md" onPress={onRetry} />
      )}
      </View>
    </View>
  );
}

function omit<T>(o: Record<string, T>, key: string) {
  const { [key]: _, ...rest } = o;
  return rest;
}
