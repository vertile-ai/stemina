// Live match updates and the server clock (apps/web/src/screens/arena/Match.tsx and parts.tsx).
// React Native has no EventSource, so the SSE route (GET /api/arena/matches/:id/events) is read with expo/fetch's
// streaming body, authenticated as api() is. The stream closes on unmount and when the app goes to the background,
// and opens again when it comes back. While no stream is open the screen polls, as the web does.
import type { MatchView } from '@app/shared';
import { useQueryClient } from '@tanstack/react-query';
import { fetch as streamFetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { API_URL, authInit } from '../auth';

const done = (v: MatchView) => v.status === 'finished' && (!!v.result || !v.waitingForOpponent);

/** Opens the match's event stream and writes every `state` into the match query. Returns whether it is live. */
export function useMatchStream(matchId: string) {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  const finished = useRef(false);

  useEffect(() => {
    let ctrl: AbortController | null = null;
    const key = ['arena', 'matches', matchId];

    async function open() {
      if (finished.current || ctrl) return;
      const mine = new AbortController();
      ctrl = mine;
      try {
        const auth = await authInit();
        const res = await streamFetch(`${API_URL}/api/arena/matches/${matchId}/events`, {
          headers: { ...auth.headers, accept: 'text/event-stream' },
          credentials: auth.credentials,
          signal: mine.signal,
        });
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done: end } = await reader.read();
          if (end) break;
          buf += decoder.decode(value, { stream: true });
          let cut: number;
          while ((cut = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, cut);
            buf = buf.slice(cut + 2);
            let event = 'message';
            let data = '';
            for (const line of chunk.split('\n')) {
              if (line.startsWith('event:')) event = line.slice(6).trim();
              else if (line.startsWith('data:')) data += line.slice(5).trimStart();
            }
            if (event !== 'state' || !data) continue;
            const v = JSON.parse(data) as MatchView;
            qc.setQueryData(key, v);
            setLive(true);
            if (done(v)) finished.current = true;
          }
        }
      } catch {
        // Aborted, offline or refused: polling covers it until the next open.
      } finally {
        if (ctrl === mine) ctrl = null;
        setLive(false);
      }
    }
    const close = () => {
      ctrl?.abort();
      ctrl = null;
      setLive(false);
    };

    void open();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        void qc.invalidateQueries({ queryKey: key });
        void open();
      } else close();
    });
    return () => {
      sub.remove();
      close();
    };
  }, [matchId, qc]);

  return live;
}

/** Wall-clock time on the server's clock: `serverNow` from the last response fixes the offset. */
export function useServerClock(serverNow: string | undefined, tickMs = 250) {
  const offset = useRef(0);
  useEffect(() => {
    if (serverNow) offset.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(t);
  }, [tickMs]);
  return now + offset.current;
}
