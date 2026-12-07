/**
 * Live scores from ESPN's public scoreboard feed. This is deliberately a
 * separate source from CFBD so showing live scores never touches the CFBD call
 * quota. CFBD game ids are ESPN event ids, so games match by id.
 */

export interface LiveInfo {
  state: "pre" | "in" | "post";
  detail: string; // e.g. "7:29 - 4th", "Halftime", "Final"
  final: boolean; // finished (not postponed or suspended), so the score can be graded
  homeScore: number | null;
  awayScore: number | null;
}

const SCOREBOARD = "https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard";

interface RawEvent {
  id: string;
  status: { type: { state: string; shortDetail: string; completed?: boolean; name?: string } };
  competitions: { competitors: { homeAway: string; score?: string }[] }[];
}

export interface PlayoffEvent {
  id: number;
  date: string;
  note: string;
  home: { id: number; name: string };
  away: { id: number; name: string };
}

interface RawPlayoffEvent {
  id: string;
  date: string;
  name?: string;
  competitions: {
    notes?: { headline?: string }[];
    competitors: { homeAway: string; team: { id: string; location?: string; displayName?: string } }[];
  }[];
}

/**
 * Every College Football Playoff game of a season, in one request. ESPN lists
 * later rounds as soon as the bracket exists, with "TBD" for teams not yet
 * decided (CFBD only adds a game once both teams are known).
 */
export async function getPlayoffEvents(season: number): Promise<PlayoffEvent[]> {
  const res = await fetch(`${SCOREBOARD}?dates=${season}&seasontype=3&limit=400`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`ESPN playoff scoreboard failed (${res.status})`);
  const json = (await res.json()) as { events?: RawPlayoffEvent[] };

  const side = (e: RawPlayoffEvent, homeAway: string) => {
    const team = e.competitions?.[0]?.competitors.find((c) => c.homeAway === homeAway)?.team;
    const id = Number(team?.id);
    const known = team && id > 0;
    return { id: known ? id : 0, name: known ? (team.location ?? team.displayName ?? "TBD") : "TBD" };
  };

  const events: PlayoffEvent[] = [];
  for (const e of json.events ?? []) {
    const note = e.competitions?.[0]?.notes?.[0]?.headline ?? "";
    if (!/college football playoff/i.test(note)) continue;
    events.push({ id: Number(e.id), date: e.date, note, home: side(e, "home"), away: side(e, "away") });
  }
  return events;
}

// ESPN groups games by Eastern-time calendar day.
const etDay = (ms: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(ms)).replace(/-/g, "");

// Kept per server instance so a burst of requests shares one ESPN fetch.
const cache = new Map<string, { at: number; data: Map<number, LiveInfo> }>();
const TTL_MS = 20_000;

/** One day's FBS scoreboard (ESPN's multi-day range queries are rejected, so it's a request per day). */
async function fetchDay(date: string): Promise<Map<number, LiveInfo>> {
  const hit = cache.get(date);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const res = await fetch(`${SCOREBOARD}?dates=${date}&groups=80&limit=500`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`ESPN scoreboard failed (${res.status})`);
  const json = (await res.json()) as { events?: RawEvent[] };

  const data = new Map<number, LiveInfo>();
  for (const e of json.events ?? []) {
    const comp = e.competitions?.[0];
    const home = comp?.competitors.find((c) => c.homeAway === "home");
    const away = comp?.competitors.find((c) => c.homeAway === "away");
    const state = e.status?.type?.state;
    if (state !== "pre" && state !== "in" && state !== "post") continue;
    data.set(Number(e.id), {
      state,
      detail: e.status.type.shortDetail,
      final: state === "post" && e.status.type.completed === true && /^STATUS_FINAL/.test(e.status.type.name ?? ""),
      homeScore: home?.score != null ? Number(home.score) : null,
      awayScore: away?.score != null ? Number(away.score) : null,
    });
  }
  cache.set(date, { at: Date.now(), data });
  return data;
}

/** Live info for every FBS game on the Eastern-time days that the given kickoff times fall on. */
export async function getLiveScores(kickoffs: number[]): Promise<Map<number, LiveInfo>> {
  const days = [...new Set(kickoffs.map(etDay))];
  const maps = await Promise.all(days.map(fetchDay));
  const merged = new Map<number, LiveInfo>();
  for (const m of maps) for (const [id, info] of m) merged.set(id, info);
  return merged;
}
