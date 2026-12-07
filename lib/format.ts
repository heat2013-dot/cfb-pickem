export function formatSpread(value: number): string {
  if (value === 0) return "PK";
  return value > 0 ? `+${value}` : `${value}`;
}

// Bowl season is split into tabs: week 1 holds every non-playoff bowl, then one tab per playoff round.
const POSTSEASON_LABELS: Record<number, string> = {
  1: "Bowls",
  2: "CFP Round 1",
  3: "CFP Quarterfinals",
  4: "CFP Semifinals",
  5: "CFP Final",
};

export function weekLabel(week: { weekNumber: number; seasonType: string }): string {
  return week.seasonType === "postseason" ? (POSTSEASON_LABELS[week.weekNumber] ?? "Bowls") : `Wk ${week.weekNumber}`;
}

export function weekName(week: { weekNumber: number; seasonType: string }): string {
  if (week.seasonType !== "postseason") return `Week ${week.weekNumber}`;
  return week.weekNumber === 1 ? "Bowl Season" : weekLabel(week);
}

/** Whether every game in a week is final, so its loser can be named. */
export function weekIsComplete(_week: { season: number; seasonType: string }, games: { status: string }[]): boolean {
  return games.length > 0 && games.every((g) => g.status === "final");
}

export function formatRank(rank: number | null): string {
  return rank ? `#${rank} ` : "";
}
