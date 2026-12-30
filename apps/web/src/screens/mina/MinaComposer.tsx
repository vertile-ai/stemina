import { MINA_FILE_BYTES } from '@app/shared';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { IconButton, cx } from '../../ui';

export interface MinaDraft { text: string; files: File[] }
export const emptyDraft: MinaDraft = { text: '', files: [] };

export function MinaComposer({ home, origin, name, draft, onChange, onSend, disabled, children }: {
  home?: boolean; origin?: DOMRectReadOnly; name: string; draft: MinaDraft; onChange: (draft: MinaDraft) => void;
  onSend: () => void; disabled?: boolean; children?: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  useLayoutEffect(() => {
    if (box.current) {
      box.current.style.height = 'auto';
      box.current.style.height = box.current.scrollHeight + 'px';
    }
  }, [draft.text]);
  useLayoutEffect(() => {
    const surface = form.current;
    if (!surface || !origin || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dest = surface.getBoundingClientRect();
    const dx = origin.x - dest.x;
    const dy = origin.y - dest.y;
    const animation = surface.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${origin.width / dest.width}, ${origin.height / dest.height})` },
      { transform: 'none' },
    ], { duration: 630, easing: 'cubic-bezier(.34, 0, .16, 1)' });
    return () => animation.cancel();
  }, [origin]);

  const addFiles = (files: FileList) => {
    const next = [...draft.files, ...Array.from(files)];
    if (next.reduce((total, f) => total + f.size, 0) > MINA_FILE_BYTES) {
      setError('Attachments must total 4 MiB or less.');
      return;
    }
    setError('');
    onChange({ ...draft, files: next });
    box.current?.focus();
  };
  const ready = !disabled && (!!draft.text.trim() || draft.files.length > 0);
  return (
    <form ref={form}
      onSubmit={e => { e.preventDefault(); if (ready) onSend(); }}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={e => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
      className={cx('flex w-full origin-top-left flex-col gap-2 rounded-24 border bg-surface p-3 text-left shadow-float focus-within:border-brand-ink sm:p-4', dragging ? 'border-brand' : 'border-line-strong')}
    >
      {draft.files.length > 0 && <ul aria-label="Attachments" className="m-0 flex max-h-24 flex-wrap gap-2 overflow-y-auto p-0">
        {draft.files.map((file, i) => <li key={i} className="flex max-w-full items-center gap-2 rounded-12 bg-track py-1 pl-3 pr-1 text-13">
          <span className="truncate">{file.name}</span>
          <IconButton data-track="mina.remove_file" tone="plain" icon="close" label={`Remove ${file.name}`} className="size-7 text-muted" iconClassName="text-16"
            onClick={() => { onChange({ ...draft, files: draft.files.filter((_, index) => index !== i) }); setError(''); }} />
        </li>)}
      </ul>}
      <textarea ref={box} id={home ? 'home-ask' : 'ask'} aria-label={`Ask ${name}`} rows={home ? 1 : 3} maxLength={500}
        placeholder={home ? 'Ask anything about your study' : `Message ${name}…`} value={draft.text}
        onChange={e => onChange({ ...draft, text: e.target.value })}
        onPaste={e => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) onSend(); } }}
        className={cx('max-h-48 w-full resize-none overflow-y-auto border-0 bg-transparent px-1 text-16 leading-normal text-ink placeholder:text-muted focus-visible:outline-none', home && 'sm:min-h-12')} />
      {error && <p role="alert" className="text-13 text-weak">{error}</p>}
      <div className="flex items-end gap-2">
        <input ref={input} type="file" multiple hidden onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }} />
        <button type="button" data-track="mina.attach" aria-label="Attach files" title="Attach files" onClick={() => input.current?.click()}
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-line bg-bg text-24 text-ink hover:bg-track">+</button>
        {children}
        <IconButton type="submit" data-track={home ? 'home.send_to_mina' : 'mina.send'} tone="brand" icon="arrow_upward" label={home ? `Send to ${name}` : 'Send'}
          disabled={!ready} className="ml-auto size-10" iconClassName="text-22" />
      </div>
    </form>
  );
}
