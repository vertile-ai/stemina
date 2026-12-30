import { randomBytes, randomUUID } from 'node:crypto';

export const newId = () => randomUUID();

/** Short human code (friend codes, school join codes): no 0/O/1/I. */
export const shortCode = (n = 6) => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(n), (b) => A[b % A.length]).join('');
};

/** The calendar day (YYYY-MM-DD) of `at` in an IANA time zone. */
export const dayIn = (timeZone: string, at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
