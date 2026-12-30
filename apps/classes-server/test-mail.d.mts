export declare const TEST_MAILBOXES: string[];
export interface TestMailRoute { user: string; pass: string }
export declare function isTestRecipient(to: unknown, mailbox: unknown): boolean;
export declare function testMailRoute(to: unknown, env?: Record<string, string | undefined>): TestMailRoute | null;
export declare function smtpMessage(mail: Record<string, any>, route: TestMailRoute): Record<string, any>;
export declare function sendTestMail(mail: Record<string, any>, route: TestMailRoute, send?: (message: Record<string, any>) => Promise<{ messageId?: string }>): Promise<{ id: string }>;
