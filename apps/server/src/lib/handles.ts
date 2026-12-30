// Default Arena handles for new sign-ins: an adjective, an animal and digits ('brave_wombat_417'). The handle is public
// (leaderboards, friends, matches) and the Privacy page promises "never your name or email", so it is never derived
// from the email. Learners can change it on their profile (3–20 of a–z, 0–9, _).
import { randomInt } from 'node:crypto';

export const HANDLE_ADJECTIVES = [
  'brave', 'bright', 'calm', 'clever', 'cosmic', 'curious', 'daring', 'eager', 'fuzzy', 'gentle', 'happy', 'jolly',
  'keen', 'kind', 'lively', 'lucky', 'mighty', 'nimble', 'plucky', 'quick', 'quiet', 'rapid', 'sharp', 'shiny',
  'snappy', 'speedy', 'steady', 'sunny', 'swift', 'witty', 'zesty', 'bold', 'chill', 'cool', 'epic', 'golden',
] as const;

export const HANDLE_ANIMALS = [
  'wombat', 'koala', 'quokka', 'echidna', 'dingo', 'emu', 'possum', 'kelpie', 'numbat', 'bilby', 'platypus', 'galah',
  'magpie', 'cockatoo', 'gecko', 'turtle', 'dolphin', 'otter', 'falcon', 'owl', 'penguin', 'panda', 'tiger', 'lynx',
  'fox', 'hare', 'badger', 'heron', 'osprey', 'seal', 'orca', 'bison', 'yak', 'raven', 'robin', 'wallaby',
] as const;

export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;
/** The shape of a generated handle, so a migration or a check can tell one from a handle the learner chose. */
export const NEUTRAL_HANDLE = /^[a-z]+_[a-z]+_\d{3}$/;

/** A random neutral handle: never longer than 20 characters, always matches HANDLE_PATTERN. */
export function neutralHandle(rand: (n: number) => number = randomInt): string {
  const adj = HANDLE_ADJECTIVES[rand(HANDLE_ADJECTIVES.length)];
  const animal = HANDLE_ANIMALS[rand(HANDLE_ANIMALS.length)];
  return `${adj}_${animal}_${String(100 + rand(900))}`;
}

/** The handle the old ensureProfile derived from an email ('jane.doe@x' → 'jane_doe', or 'jane_doe_42' on a clash). */
export function emailDerivedHandle(handle: string, email: string): boolean {
  const base = email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 16) || 'learner';
  return handle === base || new RegExp(`^${base}_\\d{1,3}$`).test(handle);
}
