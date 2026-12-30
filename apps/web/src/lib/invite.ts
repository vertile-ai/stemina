// Sign-in can leave the page (Google, email). Keep the invite until the first signed-in load.
import type { AcceptInviteResult } from '@app/shared';
import { api } from './api';

const KEY = 'stemina.invite';
const CODE = /^[A-Za-z0-9]{4,32}$/;

export const validInviteCode = (code: string | null | undefined): code is string => !!code && CODE.test(code);

export function rememberInvite(code: string) {
  try { localStorage.setItem(KEY, code); } catch { /* storage blocked: the email match on the server still links email invites */ }
}

export function rememberedInvite() {
  try {
    const code = localStorage.getItem(KEY);
    return validInviteCode(code) ? code : null;
  } catch { return null; }
}

export async function redeemRememberedInvite(code: string) {
  try {
    const result = await api<AcceptInviteResult>(`/api/invites/${code}/accept`, { body: {} });
    localStorage.removeItem(KEY);
    return result;
  } catch (e) {
    // A 404 means the code is wrong for good; a network or server error is retried on the next load.
    if ((e as { status?: number }).status === 404) try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    return null;
  }
}
