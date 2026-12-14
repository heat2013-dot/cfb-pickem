export function formatSpread(value: number): string {
  if (value === 0) return "PK";
  return value > 0 ? `+${value}` : `${value}`;
}

export function weekLabel(week: { weekNumber: number; seasonType: string }): string {
  return week.seasonType === "postseason" ? "Bowls" : `Wk ${week.weekNumber}`;
}

export function weekName(week: { weekNumber: number; seasonType: string }): string {
  return week.seasonType === "postseason" ? "Bowl Season" : `Week ${week.weekNumber}`;
}

/**
 * Whether every game in a week is final, so its loser can be named. Bowl season
 * gains playoff games a round at a time, so it only counts once the national
 * championship is in.
 */
export function weekIsComplete(
  week: { seasonType: string },
  games: { status: string; notes?: string | null }[]
): boolean {
  if (games.length === 0 || !games.every((g) => g.status === "final")) return false;
  if (week.seasonType === "postseason") {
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
