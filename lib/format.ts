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
 * Whether a week is finished enough to name its loser. Bowl season keeps
 * adding playoff games, so it only counts once the title game is long past.
 */
export function weekIsComplete(
  week: { season: number; seasonType: string },
  games: { status: string }[]
): boolean {
  if (week.seasonType === "postseason" && Date.now() < Date.UTC(week.season + 1, 0, 28)) return false;
  return games.length > 0 && games.every((g) => g.status === "final");
}

export function formatRank(rank: number | null): string {
  return rank ? `#${rank} ` : "";
}
