export type SendStatus = 'sent' | 'failed' | 'rejected_quota' | 'skipped_unsubscribed' | 'blocked_test_guard';
export type SendProvider = 'resend' | 'gmail_smtp' | 'none';
export declare const SEND_STATUSES: SendStatus[];
export declare const SEND_PROVIDERS: SendProvider[];
export declare const PROBLEM_STATUSES: SendStatus[];
export interface SendLogEntry {
  app: string;
  to: string;
  category?: string | null;
  template?: string | null;
  accountId?: string | null;
  provider: SendProvider;
  status: SendStatus;
  messageId?: string | null;
  errorCode?: string | number | null;
  errorMessage?: string | null;
  requestId?: string | null;
}
export declare function isTestAddress(email: unknown): boolean;
export declare function cleanError(message: unknown): string | null;
export declare function resendFailure(httpStatus: unknown, body: unknown): { status: SendStatus; errorCode: string; errorMessage: string | null };
export declare const CLASSES_SUBJECTS: Record<string, string>;
export declare function classesTemplate(subject: unknown, category: unknown): string | null;
export declare function sendLogRow(entry: SendLogEntry): Record<string, unknown>;
export declare function logEmailSend(sql: any, entry: SendLogEntry, options?: { timeoutMs?: number }): Promise<boolean>;
export declare function emailHealth(sql: any, options?: { minutes?: number }): Promise<{ windowMinutes: number; failed: number; rejectedQuota: number; resendSentToday: number } | null>;
