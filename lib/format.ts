export function formatSpread(value: number): string {
  if (value === 0) return "PK";
  return value > 0 ? `+${value}` : `${value}`;
}

export function weekLabel(week: { weekNumber: number; seasonType: string }): string {
  return week.seasonType === "postseason" ? `Bowl ${week.weekNumber}` : `Wk ${week.weekNumber}`;
}

export function weekName(week: { weekNumber: number; seasonType: string }): string {
  return week.seasonType === "postseason" ? `Bowl Week ${week.weekNumber}` : `Week ${week.weekNumber}`;
}

/** Whether every game in a week is final, so its loser can be named. */
export function weekIsComplete(games: { status: string }[]): boolean {
  return games.length > 0 && games.every((g) => g.status === "final");
}

/** A playoff game whose teams aren't both decided yet. */
export function teamsUnknown(game: { homeTeam: string; awayTeam: string }): boolean {
  return game.homeTeam === "TBD" || game.awayTeam === "TBD";
}

export function formatRank(rank: number | null): string {
  return rank ? `#${rank} ` : "";
}
