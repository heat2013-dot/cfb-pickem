/**
 * The whole postseason -- bowls and College Football Playoff -- is one tab
 * (postseason week 1), split into Friday-to-Thursday weeks with a heading and a
 * gap between them so the pool can pick one week at a time.
 */
export const BOWLS_TAB = 1;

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

/** The Friday (as a UTC-midnight timestamp of the calendar date) that starts the Fri-Thu week a game falls in. */
function fridayOf(date: Date): number {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(date); // YYYY-MM-DD
  const day = new Date(`${ymd}T00:00:00Z`);
  const sinceFriday = (day.getUTCDay() + 2) % 7; // Fri=0, Sat=1 ... Thu=6
  return day.getTime() - sinceFriday * DAY;
}

const short = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * For the bowl tab, the id of the first game in each week mapped to that week's
 * heading. Games must already be in kickoff order. Other weeks have none.
 */
export function tabHeadings(
  week: { seasonType: string },
  games: { id: number; startDate: Date }[]
): Map<number, { label: string; index: number }> {
  const headings = new Map<number, { label: string; index: number }>();
  if (week.seasonType !== "postseason") return headings;

  let current: number | null = null;
  let index = -1;
  for (const g of games) {
    const friday = fridayOf(g.startDate);
    if (friday === current) continue;
    current = friday;
    index++;
    headings.set(g.id, { label: `Bowl Week ${index + 1} · ${short(friday)} – ${short(friday + 6 * DAY)}`, index });
  }
  return headings;
}
