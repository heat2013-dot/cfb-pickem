import { prisma } from "@/lib/prisma";
import { getGamesForWeek, type SeasonType } from "@/lib/cfbd";
import { finalizeGame } from "@/lib/grading";
import { resolveCfbdQueryWeek, gamesForWeek, refreshWeek, advanceToNextWeek, backfillVenues } from "@/lib/sync";
import { runModel } from "@/lib/model/run";

/**
 * Pulls the latest scores for one week's games, marks any that have gone
 * final, and grades everyone's picks against them. Does not touch odds or
 * the matchup list -- that's refreshWeek()'s job.
 */
export async function pullResults(weekId: number) {
  const week = await prisma.week.findUnique({
    where: { id: weekId },
    include: { games: true },
  });
  if (!week) {
    return { refreshed: false, reason: "Week not found." };
  }

  const seasonType = week.seasonType as SeasonType;
  const queryWeekNumber = resolveCfbdQueryWeek(week.weekNumber, seasonType);
  const rawGames = await getGamesForWeek(week.season, queryWeekNumber, seasonType);
  const cfbdGames = gamesForWeek(week.weekNumber, seasonType, rawGames);
  const cfbdById = new Map(cfbdGames.map((g) => [g.id, g]));

  let gamesGraded = 0;
  for (const game of week.games) {
    const latest = cfbdById.get(game.cfbdGameId);
    if (latest?.completed && game.status !== "final" && latest.homeScore != null && latest.awayScore != null) {
      if (await finalizeGame(game.id, latest.homeScore, latest.awayScore)) gamesGraded++;
    }
  }

  return { refreshed: true, gamesGraded };
}

/**
 * The single "Refresh" button's action: re-pulls odds/matchups, grades any
 * newly-final games, and -- only if this is the current week -- tries to
 * advance to the next one. Combines refreshWeek + pullResults + (maybe)
 * advanceToNextWeek so the UI doesn't need three separate buttons.
 */
export async function refreshAll(weekId: number) {
  const week = await prisma.week.findUnique({ where: { id: weekId } });
  if (!week) {
    return { refreshed: false, reason: "Week not found." };
  }

  const odds = await refreshWeek(weekId);
  const results = await pullResults(weekId);
  const venuesBackfilled = await backfillVenues().catch(() => 0);
  const advanced = week.isCurrent ? await advanceToNextWeek(weekId) : null;

  const modelWeekIds = [weekId];
  if (advanced?.advanced) {
    const current = await prisma.week.findFirst({ where: { isCurrent: true } });
    if (current) modelWeekIds.push(current.id);
  }
  const model = await runModel(modelWeekIds);

  return { refreshed: true, odds, results, advanced, venuesBackfilled, model };
}
