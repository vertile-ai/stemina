// The database schema, one file per area so parallel workstreams rarely touch the same file. drizzle.config.ts and
// db.ts read this index. Owners are named at the top of each file; see docs/build-plan.md.
export * from './auth';
export * from './catalog';
export * from './progress';
export * from './mastery';
export * from './practice';
export * from './arena';
export * from './companions';
export * from './tutoring';
export * from './classes';
export * from './invites';
export * from './audit';
export * from './clientEvents';
export * from './email';
