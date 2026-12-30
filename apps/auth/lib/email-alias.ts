import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { and, eq, gt, like, or, sql } from 'drizzle-orm';
import { db } from './db';
import * as schema from './schema';

/** Better Auth keeps email non-null. This value is never exposed as a usable email. */
export const NO_EMAIL_SUFFIX = '@no-email.invalid';
export const MAX_EMAIL_ALIASES = 2;
const OTP_TTL_MS = 10 * 60 * 1000;
const ALIAS_OTP_PREFIX = 'email-alias:';
const aliasDelivery = new AsyncLocalStorage<string>();

export type EmailAlias = {
  id: string;
  email: string;
  primary: boolean;
  verifiedAt: Date;
};

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isNoEmail(email: string): boolean {
  return email.endsWith(NO_EMAIL_SUFFIX);
}

/** Keep the address that requested an OTP while Better Auth works with the canonical primary address. */
export function withAliasDelivery<T>(email: string, fn: () => Promise<T>): Promise<T> {
  return aliasDelivery.run(normalizeEmail(email), fn);
}

export function aliasDeliveryEmail(): string | null {
  return aliasDelivery.getStore() ?? null;
}

/** Used by the hosted route, where the request body is available before Better Auth consumes it. */
export async function withAliasDeliveryForRequest<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  const path = new URL(req.url).pathname;
  if (!path.includes('/email-otp/') && !path.endsWith('/request-password-reset')) return fn();
  const body = await req.clone().json().catch(() => null) as { email?: unknown } | null;
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
  const canonical = email ? await resolveLoginEmail(email) : null;
  return canonical && canonical !== email ? withAliasDelivery(email, fn) : fn();
}

export function noEmailAddress(userId: string): string {
  return `${userId}${NO_EMAIL_SUFFIX}`;
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function safeCodeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function aliasIdentifier(userId: string, email: string): string {
  return `${ALIAS_OTP_PREFIX}${userId}:${email}`;
}

async function findUserById(userId: string) {
  const [row] = await db.select().from(schema.user).where(eq(schema.user.id, userId));
  return row ?? null;
}

/** Synchronize legacy accounts that were created before the alias table existed. */
export async function ensureAliases(userId: string): Promise<void> {
  const user = await findUserById(userId);
  if (!user || isNoEmail(user.email) || !user.emailVerified) return;
  const [existing] = await db.select({ id: schema.emailAlias.id }).from(schema.emailAlias).where(eq(schema.emailAlias.userId, userId)).limit(1);
  if (existing) return;
  await db.insert(schema.emailAlias).values({
    id: randomUUID(),
    userId,
    email: normalizeEmail(user.email),
    primary: true,
    verifiedAt: user.updatedAt,
  }).onConflictDoNothing();
}

export async function listAliases(userId: string): Promise<EmailAlias[]> {
  await ensureAliases(userId);
  return db
    .select({ id: schema.emailAlias.id, email: schema.emailAlias.email, primary: schema.emailAlias.primary, verifiedAt: schema.emailAlias.verifiedAt })
    .from(schema.emailAlias)
    .where(eq(schema.emailAlias.userId, userId))
    .orderBy(sql`${schema.emailAlias.primary} desc`, schema.emailAlias.createdAt);
}

/** Resolve a sign-in address to Better Auth's canonical primary address. */
export async function resolveLoginEmail(email: string): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const [primary] = await db.select({ email: schema.user.email }).from(schema.user).where(sql`lower(${schema.user.email}) = ${normalized}`).limit(1);
  if (primary) return primary.email;
  const [alias] = await db
    .select({ userEmail: schema.user.email })
    .from(schema.emailAlias)
    .innerJoin(schema.user, eq(schema.user.id, schema.emailAlias.userId))
    .where(sql`lower(${schema.emailAlias.email}) = ${normalized}`)
    .limit(1);
  if (alias) return alias.userEmail;
  return null;
}

export async function startAliasVerification(userId: string, email: string, send: (code: string, email: string) => Promise<void>): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 320 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(normalized)) throw new Error('Enter a valid email address.');
  const code = String(randomInt(100000, 1000000));
  const identifier = aliasIdentifier(userId, normalized);
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.id, userId)).for('update').limit(1);
    if (!current) throw new Error('Account not found.');
    const aliases = await tx
      .select({ email: schema.emailAlias.email })
      .from(schema.emailAlias)
      .where(eq(schema.emailAlias.userId, userId));
    if (aliases.some((alias) => alias.email === normalized)) throw new Error('This email is already linked to your account.');
    if (aliases.length >= MAX_EMAIL_ALIASES) throw new Error('You can link up to two email addresses.');
    const [owned] = await tx.select({ userId: schema.emailAlias.userId }).from(schema.emailAlias).where(sql`lower(${schema.emailAlias.email}) = ${normalized}`).limit(1);
    if (owned) throw new Error('This email is already linked to a different account.');
    const [primaryOwner] = await tx.select({ userId: schema.user.id }).from(schema.user).where(sql`lower(${schema.user.email}) = ${normalized}`).limit(1);
    if (primaryOwner && primaryOwner.userId !== userId) throw new Error('This email is already linked to a different account.');
    await tx.delete(schema.verification).where(eq(schema.verification.identifier, identifier));
    await tx.insert(schema.verification).values({
      id: randomUUID(),
      identifier,
      value: hashCode(code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });
  await send(code, normalized);
}

export async function verifyAlias(userId: string, email: string, code: string): Promise<EmailAlias> {
  const normalized = normalizeEmail(email);
  const identifier = aliasIdentifier(userId, normalized);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from "user" where id = ${userId} for update`);
    const [pending] = await tx.select().from(schema.verification).where(and(eq(schema.verification.identifier, identifier), gt(schema.verification.expiresAt, new Date()))).limit(1);
    if (!pending || !safeCodeEqual(pending.value, hashCode(code.trim()))) throw new Error('The email verification code is invalid or expired.');
    await tx.delete(schema.verification).where(eq(schema.verification.id, pending.id));
    const aliases = await tx
      .select({ id: schema.emailAlias.id, email: schema.emailAlias.email, primary: schema.emailAlias.primary, verifiedAt: schema.emailAlias.verifiedAt })
      .from(schema.emailAlias)
      .where(eq(schema.emailAlias.userId, userId))
      .orderBy(sql`${schema.emailAlias.primary} desc`, schema.emailAlias.createdAt);
    const existing = aliases.find((alias) => alias.email === normalized);
    if (existing) return existing;
    if (aliases.length >= MAX_EMAIL_ALIASES) throw new Error('You can link up to two email addresses.');
    const [owned] = await tx.select({ userId: schema.emailAlias.userId }).from(schema.emailAlias).where(sql`lower(${schema.emailAlias.email}) = ${normalized}`).limit(1);
    if (owned && owned.userId !== userId) throw new Error('This email is already linked to a different account.');
    const [primaryOwner] = await tx.select({ userId: schema.user.id }).from(schema.user).where(sql`lower(${schema.user.email}) = ${normalized}`).limit(1);
    if (primaryOwner && primaryOwner.userId !== userId) throw new Error('This email is already linked to a different account.');
    const primary = aliases.length === 0;
    const id = randomUUID();
    const verifiedAt = new Date();
    await tx.insert(schema.emailAlias).values({ id, userId, email: normalized, primary, verifiedAt });
    if (primary) {
      await tx.update(schema.user).set({ email: normalized, emailVerified: true, updatedAt: verifiedAt }).where(eq(schema.user.id, userId));
    }
    return { id, email: normalized, primary, verifiedAt };
  });
}

export async function removeAlias(userId: string, aliasId: string, options: { acknowledgeLastEmail?: boolean } = {}): Promise<EmailAlias[]> {
  await ensureAliases(userId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from "user" where id = ${userId} for update`);
    const [owner] = await tx.select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, userId)).limit(1);
    const ownedAliases = await tx
      .select({ email: schema.emailAlias.email })
      .from(schema.emailAlias)
      .where(eq(schema.emailAlias.userId, userId));
    const [target] = await tx
      .select({ id: schema.emailAlias.id, email: schema.emailAlias.email, primary: schema.emailAlias.primary, verifiedAt: schema.emailAlias.verifiedAt })
      .from(schema.emailAlias)
      .where(and(eq(schema.emailAlias.id, aliasId), eq(schema.emailAlias.userId, userId)))
      .limit(1);
    if (!target) throw new Error('Email address not found.');
    if (ownedAliases.length === 1 && !options.acknowledgeLastEmail) {
      throw new Error('Confirm removing the final email address.');
    }
    // An alias login is deliberately sent to the alias but Better Auth stores the OTP under the canonical
    // primary address after resolveLoginEmail rewrites the request. Invalidate both the removed address and the
    // current canonical address (plus every old alias) while the row is locked, so a code issued before release
    // cannot authenticate a future owner of either address.
    const addresses = new Set([owner?.email, ...ownedAliases.map((row) => row.email)].filter((value): value is string => !!value));
    const emailIdentifiers = [...addresses].flatMap((email) => [
      `sign-in-otp-${email}`,
      `email-verification-otp-${email}`,
      `forget-password-otp-${email}`,
    ]);
    await tx.delete(schema.verification).where(or(
      ...(emailIdentifiers.length ? emailIdentifiers.map((identifier) => eq(schema.verification.identifier, identifier)) : [eq(schema.verification.identifier, aliasIdentifier(userId, target.email))]),
      eq(schema.verification.identifier, aliasIdentifier(userId, target.email)),
      and(like(schema.verification.identifier, 'reset-password:%'), eq(schema.verification.value, userId)),
    ));
    await tx.delete(schema.emailAlias).where(and(eq(schema.emailAlias.id, aliasId), eq(schema.emailAlias.userId, userId)));
    const remaining = await tx
      .select({ id: schema.emailAlias.id, email: schema.emailAlias.email, primary: schema.emailAlias.primary, verifiedAt: schema.emailAlias.verifiedAt })
      .from(schema.emailAlias)
      .where(eq(schema.emailAlias.userId, userId))
      .orderBy(schema.emailAlias.createdAt);
    if (target.primary && remaining.length) {
      const next = remaining[0]!;
      await tx.update(schema.emailAlias).set({ primary: true }).where(eq(schema.emailAlias.id, next.id));
      await tx.update(schema.emailAlias).set({ primary: false }).where(and(eq(schema.emailAlias.userId, userId), sql`${schema.emailAlias.id} <> ${next.id}`));
      await tx.update(schema.user).set({ email: next.email, emailVerified: true, updatedAt: new Date() }).where(eq(schema.user.id, userId));
      return remaining.map((alias) => ({ ...alias, primary: alias.id === next.id }));
    }
    if (!remaining.length) {
      await tx.update(schema.user).set({ email: noEmailAddress(userId), emailVerified: false, updatedAt: new Date() }).where(eq(schema.user.id, userId));
      return [];
    }
    return remaining;
  });
}
