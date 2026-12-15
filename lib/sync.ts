import { prisma } from "@/lib/prisma";
import { weekName } from "@/lib/format";
import { getPlayoffEvents } from "@/lib/espn";
import { cfpRound, groupBowlWeeks } from "@/lib/bowlWeeks";
import {
  getCurrentWeek,
  getTop25,
  getGamesForWeek,
  getLinesForWeek,
  getDisplayRankings,
  getRecords,
  getMediaForWeek,
  getVenues,
  getSeasonGameVenueIds,
  pickBestLine,
  logoUrl,
  type SeasonType,
  type CfbdGame,
  type CfbdLine,
  type Venue,
  type PollTable,
  type TeamRecord,
} from "@/lib/cfbd";

const DAY_MS = 24 * 60 * 60 * 1000;

function currentSeasonYear(now: Date): number {
  // The CFB season year is the calendar year it kicks off in (Aug–Jan).
  // Jan–Jul dates belong to the season that started the previous August.
  return now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear();
}

/**
 * CFBD sometimes merges the early "Week 0" slate (e.g. the season-opening
 * Ireland/Dublin or Hawaii games) into Week 1's date range instead of giving
 * it its own week number. Detect that by finding a >=3 day gap between game
 * dates -- a real single week's games never have a gap that wide.
 */
function splitByDateGap(games: CfbdGame[]): { early: CfbdGame[]; late: CfbdGame[] } | null {
  if (games.length < 2) return null;
  const sorted = [...games].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );

  let splitIndex = -1;
  let maxGapDays = 0;
  for (let i = 1; i < sorted.length; i++) {
    const gapDays =
      (new Date(sorted[i].startDate).getTime() - new Date(sorted[i - 1].startDate).getTime()) /
      DAY_MS;
    if (gapDays > maxGapDays) {
      maxGapDays = gapDays;
      splitIndex = i;
    }
  }

  if (maxGapDays >= 3 && splitIndex > 0) {
    return { early: sorted.slice(0, splitIndex), late: sorted.slice(splitIndex) };
  }
  return null;
}

/**
 * CFBD has no real "week 0": querying most endpoints (games, lines, media)
 * with week=0 returns the ENTIRE SEASON instead of just that week's slate,
 * while week 1 reliably returns the correct (possibly merged) slate for
 * both. This is the one safe place that knows that -- every caller that
 * needs to query CFBD for a Week 0 record must route through here rather
 * than passing weekNumber straight through.
 */
export function resolveCfbdQueryWeek(weekNumber: number, seasonType: SeasonType = "regular"): number {
  // CFBD keeps the whole postseason in week 1; our bowl weeks are carved out of it by date below
  if (seasonType === "postseason") return 1;
  return weekNumber === 0 ? 1 : weekNumber;
}

/**
 * Splits one CFBD query week's raw games into the real week(s) they belong
 * to. Only week 1 (regular season) can be a merged Week 0 + Week 1 slate;
 * every other query week is returned as a single bucket.
 */
function bucketsForQueryWeek(
  queryWeekNumber: number,
  seasonType: SeasonType,
  games: CfbdGame[]
): { weekNumber: number; games: CfbdGame[] }[] {
  if (seasonType === "postseason") {
    return groupBowlWeeks(games);
  }
  if (queryWeekNumber !== 1 || seasonType !== "regular") {
    return [{ weekNumber: queryWeekNumber, games }];
  }
  const split = splitByDateGap(games);
  if (!split) return [{ weekNumber: queryWeekNumber, games }];
  return [
    { weekNumber: 0, games: split.early },
    { weekNumber: 1, games: split.late },
  ];
}

/**
 * Filters a raw CFBD games list (fetched via resolveCfbdQueryWeek's result)
 * down to just the games belonging to one specific already-existing week
 * record. Shared by refreshWeek() and pullResults() so neither has to
 * reimplement the Week 0/1 split on its own.
 */
export function gamesForWeek(
  weekNumber: number,
  seasonType: SeasonType,
  rawGames: CfbdGame[]
): CfbdGame[] {
  const queryWeekNumber = resolveCfbdQueryWeek(weekNumber, seasonType);
  const buckets = bucketsForQueryWeek(queryWeekNumber, seasonType, rawGames);
  return buckets.find((b) => b.weekNumber === weekNumber)?.games ?? (seasonType === "postseason" ? [] : rawGames);
}

/**
 * Adds playoff games CFBD hasn't listed yet (later rounds, with "TBD" for teams
 * still to be decided) so the whole bracket shows up. A game CFBD already has --
 * by id, or by its unique round/bowl note -- is left to CFBD.
 */
async function withPlayoffPlaceholders(season: number, cfbdGames: CfbdGame[]): Promise<CfbdGame[]> {
  let events;
  try {
    events = await getPlayoffEvents(season);
  } catch (err) {
    console.error("playoff placeholders unavailable", err);
    return cfbdGames;
  }
  const haveId = new Set(cfbdGames.map((g) => g.id));
  const haveNote = new Set(cfbdGames.filter((g) => cfpRound(g.notes) > 1).map((g) => g.notes));
  const extra: CfbdGame[] = events
    .filter((e) => !haveId.has(e.id) && !(cfpRound(e.note) > 1 && haveNote.has(e.note)))
    .map((e) => ({
      id: e.id,
      startDate: e.date,
      completed: false,
      homeId: e.home.id,
      homeTeam: e.home.name,
      homeScore: null,
      awayId: e.away.id,
      awayTeam: e.away.name,
      awayScore: null,
      venueId: null,
      notes: e.note,
    }));
  return [...cfbdGames, ...extra];
}

function venueFields(venueId: number | null, venues: Map<number, Venue>) {
  const v = venueId != null ? venues.get(venueId) : undefined;
  if (!v) return {};
  return {
    venueId: v.id,
    venueName: v.name,
    venueCity: v.city,
    venueState: v.state,
    latitude: v.latitude,
    longitude: v.longitude,
  };
}

/**
 * Games the pool picks regardless of rankings: every bowl/playoff game,
 * conference championship games, and Army-Navy.
 */
export function isShowcaseGame(g: CfbdGame, weekNumber: number, seasonType: SeasonType): boolean {
  if (seasonType === "postseason") return true;
  if (weekNumber < 13) return false;
  const armyNavy = [g.homeTeam, g.awayTeam].every((t) => t === "Army" || t === "Navy");
  return armyNavy || /championship/i.test(g.notes ?? "");
}

/**
 * The rankings to use for a week. Weeks made up only of showcase games
 * (Army-Navy, bowls) don't need a poll of their own, so they borrow the latest
 * one for the rank labels; any other week waits until its poll is published.
 */
async function resolveRankings(season: number, queryWeek: number, seasonType: SeasonType, games: CfbdGame[]) {
  const own = await getTop25(season, queryWeek, seasonType);
  if (own) return { top25: own, rankWeek: queryWeek, rankType: seasonType };

  if (!games.length || !games.every((g) => isShowcaseGame(g, queryWeek, seasonType))) return null;
  for (let week = seasonType === "regular" ? queryWeek - 1 : 16; week >= 10; week--) {
    const earlier = await getTop25(season, week, "regular");
    if (earlier) return { top25: earlier, rankWeek: week, rankType: "regular" as SeasonType };
  }
  return null;
}

/**
 * Upserts the Top 25 matchups (with lines/broadcast) and the poll sidebar
 * tables for one week. Shared by the full weekly sync and the manual
 * per-week "Refresh Odds" button.
 */
async function upsertGamesAndPolls(
  weekId: number,
  games: CfbdGame[],
  rankByTeam: Map<string, number>,
  linesByGameId: Map<number, CfbdLine[]>,
  media: Map<number, string>,
  displayPolls: PollTable[],
  records: Map<string, TeamRecord>,
  options: {
    includeAllGames?: boolean;
    picksLocked?: boolean;
    now?: number;
    venues?: Map<number, Venue>;
    alwaysInclude?: (g: CfbdGame) => boolean;
    /** Games that belong to the season's other weeks, so moving between weeks isn't mistaken for dropping out. */
    keepGameIds?: number[];
  } = {}
): Promise<number> {
  const {
    includeAllGames = false,
    picksLocked = false,
    now = Date.now(),
    venues = new Map<number, Venue>(),
    alwaysInclude = () => false,
    keepGameIds = [],
  } = options;

  // Week 0's real slate is tiny (a handful of games league-wide), so it's
  // shown in full rather than filtered down to just ranked matchups.
  const top25Games = includeAllGames
    ? games
    : games.filter((g) => alwaysInclude(g) || rankByTeam.has(g.homeTeam) || rankByTeam.has(g.awayTeam));

  let gamesUpserted = 0;
  for (const g of top25Games) {
    const bestLine = pickBestLine(linesByGameId.get(g.id) ?? []);
    // Once a game has kicked off, finished, or the week's picks are manually
    // locked, freeze its line -- picks were made against that number and
    // must be graded against it, not whatever the market has moved to since.
    const freezeOdds = picksLocked || g.completed || new Date(g.startDate).getTime() <= now;
    await prisma.game.upsert({
      where: { cfbdGameId: g.id },
      create: {
        weekId,
        cfbdGameId: g.id,
        startDate: new Date(g.startDate),
        homeTeam: g.homeTeam,
        awayTeam: g.awayTeam,
        homeLogo: logoUrl(g.homeId),
        awayLogo: logoUrl(g.awayId),
        homeRank: rankByTeam.get(g.homeTeam) ?? null,
        awayRank: rankByTeam.get(g.awayTeam) ?? null,
        spread: bestLine?.spread ?? null,
        overUnder: bestLine?.overUnder ?? null,
        oddsProvider: bestLine?.provider ?? null,
        broadcast: media.get(g.id) ?? null,
        status: g.completed ? "final" : "scheduled",
        notes: g.notes,
        homeScore: g.homeScore,
        awayScore: g.awayScore,
        ...venueFields(g.venueId, venues),
      },
      update: {
        weekId,
        startDate: new Date(g.startDate),
        homeTeam: g.homeTeam,
        awayTeam: g.awayTeam,
        homeLogo: logoUrl(g.homeId),
        awayLogo: logoUrl(g.awayId),
        homeRank: rankByTeam.get(g.homeTeam) ?? null,
        awayRank: rankByTeam.get(g.awayTeam) ?? null,
        broadcast: media.get(g.id) ?? null,
        notes: g.notes,
        ...venueFields(g.venueId, venues),
        // Don't clobber an existing line with a null if the odds feed hasn't
        // posted yet, and don't move it at all once frozen.
        ...(bestLine && !freezeOdds
          ? { spread: bestLine.spread, overUnder: bestLine.overUnder, oddsProvider: bestLine.provider }
          : {}),
      },
    });
    gamesUpserted++;
  }

  // Drop games that no longer qualify for the Top 25 (a team fell out of the
  // rankings between syncs) -- but only if nobody has picked them yet. A
  // picked game stays even if its team later drops out, so nobody loses a
  // pick they already made.
  if (!includeAllGames) {
    await prisma.game.deleteMany({
      where: {
        weekId,
        cfbdGameId: { notIn: [...top25Games.map((g) => g.id), ...keepGameIds] },
        picks: { none: {} },
      },
    });
  }

  await prisma.pollRanking.deleteMany({ where: { weekId } });
  const rankingRows = displayPolls.flatMap((table) =>
    table.ranks.map((r) => {
      const rec = records.get(r.school);
      return {
        weekId,
        poll: table.poll,
        rank: r.rank,
        team: r.school,
        logo: logoUrl(r.teamId),
        wins: rec?.wins ?? 0,
        losses: rec?.losses ?? 0,
        ties: rec?.ties ?? 0,
      };
    })
  );
  if (rankingRows.length > 0) {
    await prisma.pollRanking.createMany({ data: rankingRows });
  }

  return gamesUpserted;
}

/**
 * Pulls the current week's Top 25 matchups (AP, or CFP once available) and
 * their opening lines, and upserts them into the DB. Safe to call repeatedly.
 */
export async function syncCurrentWeek(now: Date = new Date()) {
  const season = currentSeasonYear(now);
  const { week: weekNumber, seasonType } = await getCurrentWeek(season, now);
  const result = await syncWeek(season, weekNumber, seasonType);
  // From Army-Navy week on, make bowl matchups pickable as soon as they're set.
  if (seasonType === "regular" && weekNumber >= 15) {
    await syncWeek(season, 1, "postseason", { makeCurrent: false });
  }
  return result;
}

/** Removes bowl weeks that no longer have any games, e.g. after the schedule shifted. */
async function dropEmptyBowlWeeks(season: number, keepWeekNumbers: number[]) {
  const empty = await prisma.week.findMany({
    where: { season, seasonType: "postseason", weekNumber: { notIn: keepWeekNumbers }, games: { none: {} } },
    select: { id: true },
  });
  if (!empty.length) return;
  const ids = empty.map((w) => w.id);
  await prisma.$transaction([
    prisma.pollRanking.deleteMany({ where: { weekId: { in: ids } } }),
    prisma.week.deleteMany({ where: { id: { in: ids } } }),
  ]);
}

export async function syncWeek(
  season: number,
  weekNumber: number,
  seasonType: SeasonType,
  { makeCurrent = true }: { makeCurrent?: boolean } = {}
) {
  let games = await getGamesForWeek(season, weekNumber, seasonType);
  if (seasonType === "postseason") games = await withPlayoffPlaceholders(season, games);
  const rankings = await resolveRankings(season, weekNumber, seasonType, games);
  if (!rankings) {
    return { synced: false, reason: "No poll published yet for this week." };
  }
  const { top25, rankWeek, rankType } = rankings;

  const rankByTeam = new Map(top25.ranks.map((r) => [r.school, r.rank]));

  const [lines, displayPolls, records, media, venues] = await Promise.all([
    getLinesForWeek(season, weekNumber, seasonType),
    getDisplayRankings(season, rankWeek, rankType),
    getRecords(season),
    getMediaForWeek(season, weekNumber, seasonType),
    getVenues(),
  ]);

  const linesByGameId = new Map(lines.map((l) => [l.id, l.lines]));

  const buckets = bucketsForQueryWeek(weekNumber, seasonType, games);
  if (!buckets.length) {
    return { synced: false, reason: "No games scheduled yet." };
  }

  if (makeCurrent) {
    await prisma.week.updateMany({ data: { isCurrent: false }, where: { isCurrent: true } });
  }

  const syncedWeeks: { weekNumber: number; gamesUpserted: number }[] = [];

  for (const bucket of buckets) {
    const week = await prisma.week.upsert({
      where: { season_weekNumber_seasonType: { season, weekNumber: bucket.weekNumber, seasonType } },
      create: { season, weekNumber: bucket.weekNumber, seasonType, pollSource: top25.pollSource },
      update: { pollSource: top25.pollSource },
    });

    const gamesUpserted = await upsertGamesAndPolls(
      week.id,
      bucket.games,
      rankByTeam,
      linesByGameId,
      media,
      displayPolls,
      records,
      {
        includeAllGames: bucket.weekNumber === 0,
        picksLocked: week.picksLocked,
        venues,
        alwaysInclude: (g) => isShowcaseGame(g, bucket.weekNumber, seasonType),
        keepGameIds: seasonType === "postseason" ? games.map((g) => g.id) : [],
      }
    );

    syncedWeeks.push({ weekNumber: bucket.weekNumber, gamesUpserted });
  }

  if (seasonType === "postseason") await dropEmptyBowlWeeks(season, buckets.map((b) => b.weekNumber));

  // The "current" week is the one holding the next game that hasn't wrapped
  // up yet; if everything is in the past, fall back to the latest bucket.
  const now = Date.now();
  let currentWeekNumber = buckets[buckets.length - 1].weekNumber;
  let soonest = Infinity;
  for (const bucket of buckets) {
    for (const g of bucket.games) {
      const start = new Date(g.startDate).getTime();
      if (start + DAY_MS > now && start < soonest) {
        soonest = start;
        currentWeekNumber = bucket.weekNumber;
      }
    }
  }
  if (makeCurrent) {
    await prisma.week.update({
      where: { season_weekNumber_seasonType: { season, weekNumber: currentWeekNumber, seasonType } },
      data: { isCurrent: true },
    });
  }

  return {
    synced: true,
    season,
    seasonType,
    pollSource: top25.pollSource,
    weeks: syncedWeeks,
    gamesUpserted: syncedWeeks.reduce((sum, w) => sum + w.gamesUpserted, 0),
  };
}

/**
 * DB-only signal for the daily grade cron: is it worth paying for a full
 * CFBD re-sync to check whether the next week's poll/schedule is out yet?
 * True once it's been >=24h since the current week's last game kicked off,
 * so "current" doesn't sit on a finished week until the Wednesday sync.
 */
export async function currentWeekIsStale(now: Date = new Date()): Promise<boolean> {
  const week = await prisma.week.findFirst({
    where: { isCurrent: true },
    include: { games: { select: { startDate: true } } },
  });
  if (!week || week.games.length === 0) return false;
  const lastStart = Math.max(...week.games.map((g) => g.startDate.getTime()));
  return now.getTime() - lastStart >= DAY_MS;
}

/**
 * Manual override for the "Next Week" button: force-advances past the
 * current week regardless of the 24h-since-last-game heuristic, in case
 * someone doesn't want to wait for the next automatic sync.
 */
export async function advanceToNextWeek(currentWeekId: number) {
  const current = await prisma.week.findUnique({
    where: { id: currentWeekId },
    include: { games: { select: { status: true, startDate: true } } },
  });
  if (!current) {
    return { advanced: false, reason: "Current week not found." };
  }
  if (current.seasonType === "postseason") {
    // Bowl season is one sync for all its weeks: it adds playoff rounds as their matchups are set and re-picks the current tab.
    const result = await syncWeek(current.season, 1, "postseason");
    if (!result.synced) return { advanced: false, reason: result.reason ?? "Could not sync bowl season." };
    const now = await prisma.week.findFirst({ where: { isCurrent: true } });
    return { advanced: !!now && now.id !== current.id, label: now ? weekName(now) : undefined, ...result };
  }

  // the next regular week, or the bowls once the regular season runs out
  let seasonType: SeasonType = "regular";
  let weekNumber = current.weekNumber + 1;
  let upcoming = await getGamesForWeek(current.season, weekNumber, seasonType);
  if (!upcoming.length) {
    seasonType = "postseason";
    weekNumber = 1;
    upcoming = await getGamesForWeek(current.season, weekNumber, seasonType);
  }
  if (!upcoming.length) {
    return { advanced: false, reason: "Next week's games aren't scheduled yet." };
  }

  // A week with no poll of its own would otherwise be ready immediately, so
  // only move to it after the current week's games are over.
  const finished = current.games.every(
    (g) => g.status === "final" || Date.now() - g.startDate.getTime() >= DAY_MS
  );
  if (!finished && !(await getTop25(current.season, weekNumber, seasonType))) {
    if (seasonType === "postseason") {
      await syncWeek(current.season, weekNumber, seasonType, { makeCurrent: false });
    }
    return { advanced: false, reason: "No poll published yet for this week." };
  }

  const result = await syncWeek(current.season, weekNumber, seasonType);
  if (!result.synced) {
    return { advanced: false, reason: result.reason ?? "Could not sync next week." };
  }
  const now = await prisma.week.findFirst({ where: { isCurrent: true } });
  return { advanced: true, label: now ? weekName(now) : undefined, ...result };
}

/**
 * Manual per-week refresh: re-pulls that week's matchups (in case a team's
 * ranking changed which games count as Top 25), lines, broadcast info, and
 * poll tables. Unlike syncWeek, this targets one already-existing week and
 * never touches isCurrent or does the Week 0/1 split -- that's cron-only.
 */
export async function refreshWeek(weekId: number) {
  const week = await prisma.week.findUnique({ where: { id: weekId } });
  if (!week) {
    return { refreshed: false, reason: "Week not found." };
  }

  const seasonType = week.seasonType as SeasonType;
  const queryWeekNumber = resolveCfbdQueryWeek(week.weekNumber, seasonType);

  let rawGames = await getGamesForWeek(week.season, queryWeekNumber, seasonType);
  if (seasonType === "postseason") rawGames = await withPlayoffPlaceholders(week.season, rawGames);
  const games = gamesForWeek(week.weekNumber, seasonType, rawGames);
  const rankings = await resolveRankings(week.season, queryWeekNumber, seasonType, games);
  if (!rankings) {
    return { refreshed: false, reason: "No poll published yet for this week." };
  }
  const { top25, rankWeek, rankType } = rankings;
  const rankByTeam = new Map(top25.ranks.map((r) => [r.school, r.rank]));

  if (week.pollSource !== top25.pollSource) {
    await prisma.week.update({ where: { id: week.id }, data: { pollSource: top25.pollSource } });
  }

  const [lines, displayPolls, records, media, venues] = await Promise.all([
    getLinesForWeek(week.season, queryWeekNumber, seasonType),
    getDisplayRankings(week.season, rankWeek, rankType),
    getRecords(week.season),
    getMediaForWeek(week.season, queryWeekNumber, seasonType),
    getVenues(),
  ]);
  const linesByGameId = new Map(lines.map((l) => [l.id, l.lines]));

  const gamesUpserted = await upsertGamesAndPolls(
    week.id,
    games,
    rankByTeam,
    linesByGameId,
    media,
    displayPolls,
    records,
    {
      includeAllGames: week.weekNumber === 0,
      picksLocked: week.picksLocked,
      venues,
      alwaysInclude: (g) => isShowcaseGame(g, week.weekNumber, seasonType),
      keepGameIds: seasonType === "postseason" ? rawGames.map((g) => g.id) : [],
    }
  );

  return { refreshed: true, gamesUpserted };
}

/**
 * Fills in venue/coordinates for games stored before venues were tracked.
 * Costs two CFBD calls per season that has any such games, and nothing once
 * every game has a venue, so it's safe to run on every Refresh.
 */
export async function backfillVenues(): Promise<number> {
  const missing = await prisma.game.findMany({
    where: { venueId: null },
    select: { id: true, cfbdGameId: true, week: { select: { season: true } } },
  });
  if (missing.length === 0) return 0;

  const venues = await getVenues();
  const seasons = [...new Set(missing.map((g) => g.week.season))];
  const venueIdByGame = new Map<number, number>();
  for (const season of seasons) {
    for (const [gameId, venueId] of await getSeasonGameVenueIds(season)) {
      venueIdByGame.set(gameId, venueId);
    }
  }

  let updated = 0;
  for (const g of missing) {
    const fields = venueFields(venueIdByGame.get(g.cfbdGameId) ?? null, venues);
    if (!fields.venueId) continue;
    await prisma.game.update({ where: { id: g.id }, data: fields });
    updated++;
  }
  return updated;
}
