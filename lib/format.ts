export function formatSpread(value: number): string {
  if (value === 0) return "PK";
  return value > 0 ? `+${value}` : `${value}`;
}

// Bowl season has two tabs: week 1 holds every non-playoff bowl, week 2 the whole College Football Playoff.
const POSTSEASON_LABELS: Record<number, string> = {
  1: "Bowls",
  2: "CFP",
};

export function weekLabel(week: { weekNumber: number; seasonType: string }): string {
  return week.seasonType === "postseason" ? (POSTSEASON_LABELS[week.weekNumber] ?? "Bowls") : `Wk ${week.weekNumber}`;
}

export function weekName(week: { weekNumber: number; seasonType: string }): string {
  if (week.seasonType !== "postseason") return `Week ${week.weekNumber}`;
  return week.weekNumber === 1 ? "Bowl Season" : "College Football Playoff";
}

/**
 * Whether every game in a week is final, so its loser can be named. The playoff
 * tab gains a round at a time, so it only counts once the national championship is in.
 */
export function weekIsComplete(
  week: { seasonType: string; weekNumber: number },
  games: { status: string; notes?: string | null }[]
): boolean {
  if (games.length === 0 || !games.every((g) => g.status === "final")) return false;
  if (week.seasonType === "postseason" && week.weekNumber === 2) {
    return games.some((g) => /national championship/i.test(g.notes ?? ""));
  }
  return true;
}

/** A playoff game whose teams aren't both decided yet. */
export function teamsUnknown(game: { homeTeam: string; awayTeam: string }): boolean {
  return game.homeTeam === "TBD" || game.awayTeam === "TBD";
}

export function formatRank(rank: number | null): string {
  return rank ? `#${rank} ` : "";
}
