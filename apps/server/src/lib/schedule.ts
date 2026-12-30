// League scheduling helpers with no I/O (unit-tested in test/arena.test.ts). Owner: workstream D.
const TZ = 'Australia/Adelaide';

/** Round robin by the circle method: rounds of [home, away] pairs; the second half swaps home and away. */
export function roundRobin<T>(teams: T[]): [T, T][][] {
  const xs: (T | null)[] = teams.length % 2 ? [...teams, null] : [...teams];
  const n = xs.length;
  const rounds: [T, T][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [T, T][] = [];
    for (let i = 0; i < n / 2; i++) {
      const h = xs[i];
      const a = xs[n - 1 - i];
      if (h != null && a != null) pairs.push(r % 2 ? [a, h] : [h, a]);
    }
    rounds.push(pairs);
    xs.splice(1, 0, xs.pop()!);
  }
  return [...rounds, ...rounds.map((ps) => ps.map(([h, a]) => [a, h] as [T, T]))];
}

/** A wall-clock time on a calendar day in a time zone ("2026-11-16", "16:00", Adelaide) as a Date. */
export function atLocal(day: string, time: string, timeZone = TZ) {
  const guess = new Date(`${day}T${time}:00Z`);
  const off = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(guess).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = off.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  const mins = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
  return new Date(guess.getTime() - mins * 60_000);
}

/** The local calendar day that contains `now` in a time zone, as its first instant and the next day's first instant. */
export function localDayWindow(now: Date, timeZone = TZ) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { day, start: localMidnight(day, timeZone), end: localMidnight(next.toISOString().slice(0, 10), timeZone) };
}

/** Like atLocal(day, '00:00'), but the offset is read again at the answer, so a day on which daylight saving starts
 *  or ends (the change is at 2 or 3 am) still starts at its own midnight. */
function localMidnight(day: string, timeZone: string) {
  const offsetMin = (at: Date) => {
    const off = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    const m = off.match(/GMT([+-])(\d{2}):?(\d{2})?/);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
  };
  const guess = new Date(`${day}T00:00:00Z`);
  const first = new Date(guess.getTime() - offsetMin(guess) * 60_000);
  return new Date(guess.getTime() - offsetMin(first) * 60_000);
}

export interface TableRow {
  name: string;
  wins: number;
  losses: number;
  points: number;
}

/** League table order: points, then wins, then fewer losses, then name. */
export const tableOrder = (a: TableRow, b: TableRow) => b.points - a.points || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name);

/**
 * Season-end moves inside one course: each team's division next season (division 1 is the top). In every division
 * the top 2 move to the next higher existing division and the bottom 2 to the next lower one; a division with no
 * neighbour on that side keeps them. With fewer than 4 teams promotion wins and nobody moves twice. A division where
 * nobody has played yet does not move.
 */
export function leagueMoves<T extends TableRow & { division: number }>(teams: T[]): Map<T, number> {
  const next = new Map<T, number>(teams.map((t) => [t, t.division]));
  const divisions = [...new Set(teams.map((t) => t.division))].sort((a, b) => a - b);
  divisions.forEach((d, i) => {
    const table = teams.filter((t) => t.division === d).sort(tableOrder);
    if (table.every((t) => !t.wins && !t.losses && !t.points)) return;
    const up = divisions[i - 1];
    const down = divisions[i + 1];
    const promoted = up === undefined ? [] : table.slice(0, 2);
    for (const t of promoted) next.set(t, up!);
    if (down !== undefined) for (const t of table.slice(-2)) if (!promoted.includes(t)) next.set(t, down);
  });
  return next;
}
