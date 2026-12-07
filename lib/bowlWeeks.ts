/**
 * Bowl season has two tabs: week 1 holds every non-playoff bowl and week 2 holds
 * the whole College Football Playoff. Each is split into sections with a heading
 * and a gap between them -- Saturday-to-Friday weeks for the bowls, one section
 * per round for the playoff -- so the pool can pick one section at a time.
 */
export const BOWLS_TAB = 1;
export const CFP_TAB = 2;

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

const ROUND_LABELS = ["", "CFP Round 1", "CFP Quarterfinals", "CFP Semifinals", "CFP Final"];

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
 * For a bowl-season tab, the id of the first game in each section mapped to that
 * section's heading. Games must already be in kickoff order. Other weeks have none.
 */
export function tabHeadings(
  week: { seasonType: string; weekNumber: number },
  games: { id: number; startDate: Date; notes?: string | null }[]
): Map<number, { label: string; index: number }> {
  const headings = new Map<number, { label: string; index: number }>();
  if (week.seasonType !== "postseason") return headings;

  let current: number | null = null;
  let index = -1;
  for (const g of games) {
    let key: number;
    let label: string;
    if (week.weekNumber === BOWLS_TAB) {
      key = saturdayOf(g.startDate);
      label = `Bowl Week ${index + 2} · ${short(key)} – ${short(key + 6 * DAY)}`;
    } else if (week.weekNumber === CFP_TAB) {
      key = cfpRound(g.notes) || 1;
      label = ROUND_LABELS[key];
    } else {
      return headings;
    }
    if (key === current) continue;
    current = key;
    index++;
    headings.set(g.id, { label, index });
  }
  return headings;
}
