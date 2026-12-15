/**
 * Bowl season -- bowls and College Football Playoff together -- is split into
 * Friday-to-Thursday weeks, and each is its own tab so the pool picks one week at
 * a time. Postseason week N is the Nth such week.
 */

/** 0 = not a playoff game, otherwise 1 first round, 2 quarterfinal, 3 semifinal, 4 national championship. */
export function cfpRound(note: string | null | undefined): 0 | 1 | 2 | 3 | 4 {
  const n = note ?? "";
  if (!/playoff|\bCFP\b/i.test(n)) return 0;
  if (/national championship/i.test(n)) return 4;
  if (/semifinal/i.test(n)) return 3;
  if (/quarterfinal/i.test(n)) return 2;
  if (/first round/i.test(n)) return 1;
  return 0;
}

const DAY = 86_400_000;

/** The Friday (as a UTC-midnight timestamp) that starts the central-time Fri-Thu week a game falls in. */
function fridayOf(date: Date | string): number {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(date)); // YYYY-MM-DD
  const day = Date.parse(`${ymd}T00:00:00Z`);
  const sinceFriday = (new Date(day).getUTCDay() + 2) % 7; // Fri=0, Sat=1 ... Thu=6
  return day - sinceFriday * DAY;
}

/** Splits bowl-season games into numbered Fri-Thu weeks, keeping each game's order. Weeks with no games are skipped. */
export function groupBowlWeeks<T extends { startDate: Date | string }>(games: T[]): { weekNumber: number; games: T[] }[] {
  const fridays = [...new Set(games.map((g) => fridayOf(g.startDate)))].sort((a, b) => a - b);
  return fridays.map((friday, i) => ({
    weekNumber: i + 1,
    games: games.filter((g) => fridayOf(g.startDate) === friday),
  }));
}

/** "Dec 18 – Dec 24": the Fri-Thu span a bowl week's games fall in. */
export function bowlWeekRange(games: { startDate: Date }[]): string | null {
  if (games.length === 0) return null;
  const friday = Math.min(...games.map((g) => fridayOf(g.startDate)));
  const short = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${short(friday)} – ${short(friday + 6 * DAY)}`;
}
