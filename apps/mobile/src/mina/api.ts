// POST /api/mina for the phone: JSON for text, multipart with the files (as the web's AskMina), and stoppable. api()
// has neither a signal nor FormData, so this sends the request itself, authenticated the same way (authInit).
import type { MinaTurn } from '@app/shared';
import { File } from 'expo-file-system';
import { API_URL, ApiError, authInit } from '../auth';

/** A picked photo or file. */
export type Attachment = { uri: string; name: string; type: string; size: number };

export async function askMina(text: string, conversationId: string | undefined, files: Attachment[], signal: AbortSignal): Promise<MinaTurn> {
  const auth = await authInit();
  let body: string | FormData;
  const headers: Record<string, string> = { ...auth.headers };
  if (files.length) {
    const form = new FormData();
    form.append('text', text);
    if (conversationId) form.append('conversationId', conversationId);
    // The global fetch is expo/fetch, which takes a part with bytes() (not React Native's { uri } parts); the name and
    // type are the picker's, since the cached copy's file name is not the learner's.
    for (const f of files) form.append('attachments', { name: f.name, type: f.type, bytes: () => new File(f.uri).bytes() } as unknown as Blob);
    body = form;
    headers['X-Mina-Upload'] = '1';
  } else {
    body = JSON.stringify({ text, conversationId });
    headers['content-type'] = 'application/json';
  }
  // Offline reads as auth.ts's api() does; Stop (an abort) passes through for the screen to recognise.
  const res = await fetch(`${API_URL}/api/mina`, { method: 'POST', headers, body, credentials: auth.credentials, signal }).catch((e) => {
    if (signal?.aborted) throw e;
    throw new Error("Can't reach Stemina. Check your connection and try again.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  return data as MinaTurn;
}
