// Role-based access. The product fixes the list of permissions; each org decides which roles it has and which
// permissions each role holds (stored in the roles table). The server is the one that enforces them; clients use
// can() only to hide controls the signed-in person cannot use.
//
// Learners hold no permissions: everything a learner does is about their own data, which the server scopes by
// user id. Permissions are for staff screens.

export const PERMISSIONS = [
  { key: 'tutoring.manage', label: 'Read and update tutoring requests' },
  { key: 'content.manage', label: 'Reload and preview course content' },
  { key: 'arena.manage', label: 'Run seasons and school leagues' },
  { key: 'members.manage', label: 'Manage members and roles' },
] as const;

export type Permission = (typeof PERMISSIONS)[number]['key'];

export interface Role {
  key: string;
  name: string;
  permissions: Permission[];
}

/** The org every self-registered learner joins. */
export const LEARNER_ORG = { id: 'stemina', name: 'Stemina' } as const;
export const LEARNER_ROLE = 'learner';

/** The roles a new org starts with. */
export const DEFAULT_ROLES: Role[] = [
  { key: 'owner', name: 'Owner', permissions: PERMISSIONS.map((p) => p.key) },
  { key: 'tutor', name: 'Tutor', permissions: ['tutoring.manage'] },
  { key: LEARNER_ROLE, name: 'Learner', permissions: [] },
];

export const can = (role: { permissions: readonly string[] } | undefined, p: Permission) => !!role?.permissions.includes(p);

export const permissionLabel = (p: Permission) => PERMISSIONS.find((x) => x.key === p)!.label;
