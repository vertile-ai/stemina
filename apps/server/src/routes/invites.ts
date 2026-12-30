// Invite feature: shareable invite links and email invites.
import { type AcceptInviteResult, type CreateInviteInput, type InviteCreated, type InviteInfo, type MyInvite } from '@app/shared';
import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { type AppEnv, badRequest, jsonBody, notFound, userId } from '../context';
import { db } from '../db';
import { WEB_ORIGIN } from '../auth';
import { notDeleted } from '../lib/account';
import { audited, hashRef } from '../lib/audit';
import { newId, shortCode } from '../lib/ids';
import { playInviteMail, sendEmail } from '../lib/email';
import { friendships, invites, profiles, user } from '../schema';

export const invitesRoute = new Hono<AppEnv>();

/** POST /api/invites/create - Create a new invite */
invitesRoute.post('/create', audited({
  action: 'play.invite_create',
  readResult: true,
  target: ({ result }) => ({ type: 'invite', id: result?.id }),
  // The allow-list: whether an email was given and its domain, never the address.
  record: { hasEmail: ({ body }) => Boolean(body?.email), emailDomain: ({ body }) => String(body?.email ?? '').split('@')[1], emailSent: 'result.emailSent' },
}), async (c) => {
  const id = userId(c);
  const body = await jsonBody<CreateInviteInput>(c);

  const email = body.email?.trim().toLowerCase();
  if (email && (email.length < 3 || email.length > 320 || !email.includes('@'))) {
    throw badRequest('Invalid email address');
  }

  // Get inviter's name for the email
  const [inviter] = await db.select({ name: user.name }).from(user).where(eq(user.id, id));
  if (!inviter) throw badRequest('User not found');

  const inviteId = newId();
  const inviteCode = shortCode(8);

  await db.insert(invites).values({
    id: inviteId,
    inviterId: id,
    inviteeEmail: email ?? null,
    inviteCode,
    status: 'pending',
  });

  const inviteUrl = `${WEB_ORIGIN}/sign-up?invite=${inviteCode}`;

  // Send email if an email address was provided. The invite exists either way, so a mail failure (or a missing
  // RESEND_API_KEY) is reported as emailSent: false and the inviter can share the link by hand.
  let emailSent = false;
  if (email) {
    const mailContent = playInviteMail({
      inviterName: inviter.name,
      inviteUrl,
      recipientEmail: email,
    });
    emailSent = await sendEmail(email, mailContent).catch(() => false);
  }

  return c.json<InviteCreated>({
    id: inviteId,
    inviteCode,
    inviteUrl,
    inviteeEmail: email,
    emailSent,
  });
});

/** GET /api/invites/mine - Get all invites created by the current user */
invitesRoute.get('/mine', async (c) => {
  const id = userId(c);

  const rows = await db
    .select({
      id: invites.id,
      inviteCode: invites.inviteCode,
      inviteeEmail: invites.inviteeEmail,
      inviteeId: invites.inviteeId,
      inviteeName: user.name,
      inviteeDeletedAt: user.deletedAt,
      status: invites.status,
      createdAt: invites.createdAt,
      acceptedAt: invites.acceptedAt,
    })
    .from(invites)
    .leftJoin(user, eq(user.id, invites.inviteeId))
    .where(eq(invites.inviterId, id))
    .orderBy(desc(invites.createdAt));

  return c.json<MyInvite[]>(
    rows.map((r) => ({
      id: r.id,
      inviteCode: r.inviteCode,
      inviteUrl: `${WEB_ORIGIN}/sign-up?invite=${r.inviteCode}`,
      inviteeEmail: r.inviteeEmail,
      inviteeName: r.inviteeDeletedAt ? null : r.inviteeName,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      acceptedAt: r.acceptedAt?.toISOString() ?? null,
    })),
  );
});

/** GET /api/invites/:code/info - Get info about an invite (public, before sign-up) */
invitesRoute.get('/:code/info', async (c) => {
  const code = c.req.param('code');
  if (!code) throw badRequest('Invite code required');

  const [invite] = await db
    .select({
      status: invites.status,
      inviterId: invites.inviterId,
      inviterName: user.name,
      acceptedAt: invites.acceptedAt,
    })
    .from(invites)
    .innerJoin(user, eq(user.id, invites.inviterId))
    // A deleted inviter's links stop working, so their name is never shown.
    .where(and(eq(invites.inviteCode, code), notDeleted(invites.inviterId)))
    .limit(1);

  if (!invite) throw notFound('Invite not found');

  let status: 'valid' | 'expired' | 'used' = 'valid';
  if (invite.status === 'expired') {
    status = 'expired';
  } else if (invite.status === 'accepted' || invite.acceptedAt) {
    status = 'used';
  }

  return c.json<InviteInfo>({
    inviterName: invite.inviterName,
    status,
  });
});

/** A new account is only credited to an invite for this long after it was created (the link is opened before sign-up). */
const ACCEPT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * POST /api/invites/:code/accept - opening a link can introduce two players, even when neither is new.
 * Email invites are single-use and belong to the invited address; a shareable link (no email) stays open and each
 * person who joins through it gets their own accepted row, so one link can bring in a whole class.
 */
invitesRoute.post('/:code/accept', audited({
  action: 'play.invite_accept',
  readResult: true,
  target: ({ params }) => ({ type: 'invite', id: hashRef(params?.code) }), // the code is a sign-up credential: a hash prefix identifies it
  record: { accepted: 'result.accepted', reason: 'result.reason' },
}), async (c) => {
  const id = userId(c);
  const code = c.req.param('code');
  const [me] = await db.select({ email: user.email, createdAt: user.createdAt }).from(user).where(eq(user.id, id));
  if (!me) throw badRequest('User not found');
  const none = (reason: AcceptInviteResult['reason'], friend?: AcceptInviteResult['friend']) =>
    c.json<AcceptInviteResult>({ accepted: false, reason, friend });
  const [invite] = await db.select().from(invites).where(and(eq(invites.inviteCode, code), notDeleted(invites.inviterId))).limit(1);
  if (!invite) throw notFound('Invite not found');
  if (invite.inviterId === id) return none('own-invite');
  // Email sign-up can already have credited this invitation before the first signed-in page loads.
  if (invite.status !== 'pending' && !(invite.status === 'accepted' && invite.inviteeId === id)) return none('not-pending');
  if (invite.inviteeEmail && invite.inviteeEmail !== me.email.toLowerCase()) return none('wrong-email');

  const [sender] = await db.select({ handle: profiles.handle, code: profiles.friendCode, status: friendships.status })
    .from(profiles)
    .leftJoin(friendships, and(eq(friendships.userId, id), eq(friendships.friendId, profiles.userId)))
    .where(eq(profiles.userId, invite.inviterId));
  const friend = sender && !sender.status ? { handle: sender.handle, code: sender.code } : undefined;
  if (Date.now() - me.createdAt.getTime() > ACCEPT_WINDOW_MS) return none('not-new', friend);
  const [already] = await db.select({ id: invites.id }).from(invites).where(eq(invites.inviteeId, id)).limit(1);
  if (already) return none('already-accepted', friend);

  if (invite.inviteeEmail) {
    await db.update(invites).set({ inviteeId: id, status: 'accepted', acceptedAt: new Date() }).where(and(eq(invites.id, invite.id), eq(invites.status, 'pending')));
  } else {
    await db.insert(invites).values({ id: newId(), inviterId: invite.inviterId, inviteeEmail: me.email.toLowerCase(), inviteeId: id, inviteCode: shortCode(8), status: 'accepted', acceptedAt: new Date() });
  }
  return c.json<AcceptInviteResult>({ accepted: true, friend });
});

/** Internal function to mark an invite as accepted */
export async function acceptInvite(inviteCode: string, inviteeId: string): Promise<void> {
  await db
    .update(invites)
    .set({
      inviteeId,
      status: 'accepted',
      acceptedAt: new Date(),
    })
    .where(and(eq(invites.inviteCode, inviteCode), eq(invites.status, 'pending')));
}
