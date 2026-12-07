import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getLiveScores, type LiveInfo } from "@/lib/espn";
import { finalizeGame } from "@/lib/grading";
import { gradeModelPicks } from "@/lib/model/run";

export const dynamic = "force-dynamic";

const MIN = 60_000;

/**
 * Live scores for one week's games. Only talks to ESPN while something is
 * actually in progress (or about to be), and the response is CDN-cached for a
 * few seconds so any number of viewers share a single upstream fetch.
 *
 * The same feed says when a game has ended, so finished games are marked final
 * and graded right here -- no CFBD calls, and no one has to press Refresh.
 */
export async function GET(request: NextRequest) {
  const weekId = Number(request.nextUrl.searchParams.get("week"));
  if (!weekId) return NextResponse.json({ error: "week is required" }, { status: 400 });

  const games = await prisma.game.findMany({
    where: { weekId },
    select: { id: true, cfbdGameId: true, startDate: true, status: true, updatedAt: true },
  });
  const now = Date.now();
  const open = games.filter((g) => g.status !== "final");
  // started within the last 12 hours (or starting within 30 min) and either not final yet or only
  // just graded, so every open page learns a game ended and refreshes its results
  const active = games.filter((g) => {
    const t = g.startDate.getTime();
    const recentlyFinal = g.status === "final" && now - g.updatedAt.getTime() < 15 * MIN;
    return (g.status !== "final" || recentlyFinal) && t <= now + 30 * MIN && t >= now - 12 * 60 * MIN;
  });

  const cache = { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=20" };

  if (active.length === 0) {
    const nextStart = open.map((g) => g.startDate.getTime()).filter((t) => t > now).sort((a, b) => a - b)[0];
    // check back shortly before the next kickoff, otherwise stop polling
    const pollMs = nextStart != null && nextStart - now < 6 * 60 * MIN ? Math.max(MIN, nextStart - now - 30 * MIN) : 0;
    return NextResponse.json({ scores: {}, pollMs }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } });
  }

  try {
    const live = await getLiveScores(active.map((g) => g.startDate.getTime()));
    const scores: Record<number, LiveInfo> = {};
    let finalized = 0;
    for (const g of active) {
      const info = live.get(g.cfbdGameId);
      if (!info || !(info.state === "in" || info.final)) continue;
      scores[g.id] = info;
      if (info.final && g.status !== "final" && info.homeScore != null && info.awayScore != null) {
        if (await finalizeGame(g.id, info.homeScore, info.awayScore)) finalized++;
      }
    }
    if (finalized > 0) {
      await gradeModelPicks().catch((err) => console.error("model grading failed", err));
      for (const path of ["/", "/standings", "/model", "/map"]) revalidatePath(path);
    }
    return NextResponse.json({ scores, pollMs: 30_000 }, { headers: cache });
  } catch (err) {
    console.error("live scores failed", err);
    return NextResponse.json(
      { scores: {}, pollMs: 60_000, error: err instanceof Error ? err.message : "failed" },
      { headers: cache }
    );
  }
}
