// Invite feature: request and response types for /api/invites/*.

/** POST /api/invites/create */
export interface CreateInviteInput {
  /** Optional: email to send the invite to */
  email?: string;
}

/** Response from creating an invite */
export interface InviteCreated {
  /** The invite ID */
  id: string;
  /** The shareable invite code */
  inviteCode: string;
  /** The full invite URL */
  inviteUrl: string;
  /** The email invited (if provided) */
  inviteeEmail?: string;
  /** True when the invitation email was handed to the mail service; false for link invites or when sending failed */
  emailSent: boolean;
}

/** POST /api/invites/:code/accept. Sign-up credit and an optional friend request are separate. */
export interface AcceptInviteResult {
  accepted: boolean;
  reason?: 'not-new' | 'own-invite' | 'already-accepted' | 'not-pending' | 'wrong-email';
  friend?: { handle: string; code: string };
}

/** GET /api/invites/mine */
export interface MyInvite {
  id: string;
  inviteCode: string;
  inviteUrl: string;
  inviteeEmail: string | null;
  inviteeName: string | null;
  status: 'pending' | 'accepted' | 'expired';
  createdAt: string;
  acceptedAt: string | null;
}

/** GET /api/invites/:code/info (public) */
export interface InviteInfo {
  inviterName: string;
  status: 'valid' | 'expired' | 'used';
}
