import { MINA_FILE_BYTES } from '@app/shared';
import { badRequest } from '../context';

export type MinaAttachment = { type: 'text'; text: string } | { type: 'file'; data: string; mediaType: string; filename: string };

/** Encode uploaded bytes locally so stored binary parts are JSON-safe SDK input. */
export async function minaFileParts(files: File[], anthropic: boolean): Promise<MinaAttachment[]> {
  if (files.reduce((total, file) => total + file.size, 0) > MINA_FILE_BYTES) throw badRequest('Attachments must total 4 MiB or less.');
  const parts: MinaAttachment[] = [];
  for (const file of files) {
    if (!file.size) throw badRequest(`${file.name} is empty.`);
    const data = new Uint8Array(await file.arrayBuffer());
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const byExtension: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm' };
    let mediaType = !file.type || file.type === 'application/octet-stream' ? byExtension[ext] ?? '' : file.type;
    if (mediaType === 'audio/x-wav') mediaType = 'audio/wav';
    const image = anthropic ? ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mediaType) : mediaType.startsWith('image/');
    const gatewayMedia = !anthropic && (mediaType.startsWith('video/') || ['audio/wav', 'audio/mp3', 'audio/mpeg'].includes(mediaType));
    if (mediaType === 'application/pdf' || image || gatewayMedia) {
      parts.push({ type: 'file', data: Buffer.from(data).toString('base64'), mediaType, filename: file.name });
      continue;
    }
    // Browsers frequently omit MIME types for source, Markdown, CSV and other text files.
    try {
      const encoding = data[0] === 255 && data[1] === 254 ? 'utf-16le' : data[0] === 254 && data[1] === 255 ? 'utf-16be' : 'utf-8';
      const text = new TextDecoder(encoding, { fatal: true }).decode(data);
      if (/[\x00-\x08\x0e-\x1f]/.test(text)) throw new Error('Binary content');
      parts.push({ type: 'text', text: `Attached file: ${file.name}\n\n${text}` });
    } catch {
      throw badRequest(`This model cannot read ${file.name} in this format. Try PDF or plain text.`);
    }
  }
  return parts;
}

export function minaUserContent(text: string, attachments?: MinaAttachment[]) {
  return attachments?.length ? [...attachments, { type: 'text' as const, text }] : text;
}
