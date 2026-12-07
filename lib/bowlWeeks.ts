/**
 * The Bowls tab holds every non-playoff bowl, which run for three weeks. They're
 * grouped into Saturday-to-Friday weeks (Central time) so the pool can pick one
 * week at a time, with a gap and heading between weeks.
 */
export function isBowlTab(week: { seasonType: string; weekNumber: number }): boolean {
  return week.seasonType === "postseason" && week.weekNumber === 1;
}

const DAY = 86_400_000;

/** The Saturday (as a UTC-midnight timestamp of the calendar date) that starts the Sat-Fri week a game falls in. */
function saturdayOf(date: Date): number {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(date); // YYYY-MM-DD
  const day = new Date(`${ymd}T00:00:00Z`);
  const sinceSaturday = (day.getUTCDay() + 1) % 7; // Sat=0, Sun=1 ... Fri=6
  return day.getTime() - sinceSaturday * DAY;
}

const short = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * For each Sat-Fri week, the id of its first game mapped to the week's heading,
 * e.g. "Bowl Week 2 · Dec 19 – Dec 25". Games must already be in kickoff order.
 */
export function bowlWeekHeadings(games: { id: number; startDate: Date }[]): Map<number, { label: string; index: number }> {
  const headings = new Map<number, { label: string; index: number }>();
  let current: number | null = null;
  let index = -1;
  for (const g of games) {
    const start = saturdayOf(g.startDate);
    if (start === current) continue;
    current = start;
    index++;
    headings.set(g.id, { label: `Bowl Week ${index + 1} · ${short(start)} – ${short(start + 6 * DAY)}`, index });
  }
  return headings;
}
