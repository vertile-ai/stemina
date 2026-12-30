// Encode calculator state in the URL so a result can be saved or shared.
import { useEffect, useRef, useState } from 'react';

const PARAM = 'q';

function toUrlSafe(bytes: Uint8Array) {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromUrlSafe(text: string) {
  const pad = text.replace(/-/g, '+').replace(/_/g, '/');
  const b64 = pad + '==='.slice((pad.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function encodeState(data: unknown): string {
  return toUrlSafe(new TextEncoder().encode(JSON.stringify(data)));
}

export function decodeState<T>(text: string): T | null {
  try {
    return JSON.parse(new TextDecoder().decode(fromUrlSafe(text))) as T;
  } catch {
    return null;
  }
}

export function readShareParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URL(window.location.href).searchParams.get(PARAM);
}

/** Write `data` into `?q=` on the current path, leaving the hash alone. */
export function writeShareParam(data: unknown) {
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, encodeState(data));
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  return `${url.origin}${url.pathname}${url.search}${url.hash}`;
}

export function stateFromUrl<T>(): T | null {
  const raw = readShareParam();
  return raw ? decodeState<T>(raw) : null;
}

/**
 * Calculator state that survives a reload (localStorage) and can be shared as a URL.
 * A `?q=` value on first load wins over the stored copy. Later edits update the query string
 * so a refresh or "Save or share result" keeps the current figures.
 */
export function useShareable<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    const fromUrl = stateFromUrl<T>();
    if (fromUrl !== null) return fromUrl;
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved) as T;
    } catch {
      // Private browsing, or a corrupt stored value: fall through to the default.
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  const skipUrl = useRef(readShareParam() === null);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private browsing: the calculator still works, it just does not persist.
    }
    if (skipUrl.current) {
      skipUrl.current = false;
      return;
    }
    writeShareParam(value);
  }, [key, value]);
  const shareUrl = () => writeShareParam(value);
  return [value, setValue, shareUrl] as const;
}
