/**
 * The whole postseason -- bowls and College Football Playoff -- is one tab
 * (postseason week 1), split into Friday-to-Thursday weeks with a heading and a
 * gap between them so the pool can pick one week at a time. A playoff round is
 * never split: the week it starts in stretches to take in the rest of it.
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

/** A game's central-time calendar date, as a UTC-midnight timestamp. */
function dayOf(date: Date): number {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(date); // YYYY-MM-DD
  return Date.parse(`${ymd}T00:00:00Z`);
}

/** The Friday that starts the Fri-Thu week a day falls in. */
function fridayOf(day: number): number {
  const sinceFriday = (new Date(day).getUTCDay() + 2) % 7; // Fri=0, Sat=1 ... Thu=6
  return day - sinceFriday * DAY;
}

const short = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * For the bowl tab, the id of the first game in each week mapped to that week's
 * heading. Games must already be in kickoff order. Other weeks have none.
 */
export function tabHeadings(
  week: { seasonType: string },
  games: { id: number; startDate: Date; notes?: string | null }[]
): Map<number, { label: string; index: number }> {
  const headings = new Map<number, { label: string; index: number }>();
  if (week.seasonType !== "postseason") return headings;

  const roundEnds = new Map<number, number>(); // playoff round -> the day of its last game
  for (const g of games) {
    const round = cfpRound(g.notes);
    if (round) roundEnds.set(round, dayOf(g.startDate));
  }

  const sections: { firstId: number; start: number; end: number }[] = [];
  for (const g of games) {
    const day = dayOf(g.startDate);
    let section = sections.at(-1);
    if (!section || day > section.end) {
      const friday = fridayOf(day);
      // a week that follows a stretched one starts the day after it, so headings never overlap
      const start = section ? Math.max(friday, section.end + DAY) : friday;
      section = { firstId: g.id, start, end: friday + 6 * DAY };
      sections.push(section);
    }
    const round = cfpRound(g.notes);
    if (round) section.end = Math.max(section.end, roundEnds.get(round)!);
  }

  sections.forEach(({ firstId, start, end }, index) => {
    headings.set(firstId, { label: `Bowl Week ${index + 1} · ${short(start)} – ${short(end)}`, index });
  });
  return headings;
}
