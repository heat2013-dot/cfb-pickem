import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pullResults } from "@/lib/refresh";
import { currentWeekIsStale, refreshWeek, syncCurrentWeek } from "@/lib/sync";
import { runModel } from "@/lib/model/run";

export const dynamic = "force-dynamic";

// Runs daily so game results get graded without anyone needing to click
// "Pull Results" -- same logic that button uses.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const week = await prisma.week.findFirst({ where: { isCurrent: true } });
    if (!week) {
      return NextResponse.json({ refreshed: false, reason: "No current week has been synced yet." });
    }
    const result = await pullResults(week.id);

    // Once the current week's last game is >=24h old, try pulling the next
    // week's poll/schedule so "current" advances without waiting for
    // Wednesday's full sync. Cheap no-op on days it's not due yet.
    // Bowl season is one long week whose matchups and lines keep changing
    // (new playoff rounds), so refresh it daily instead of advancing.
    const advanced =
      week.seasonType === "postseason"
        ? await refreshWeek(week.id)
        : (await currentWeekIsStale())
          ? await syncCurrentWeek()
          : null;

    // Ahead of bowl season, keep its matchups and lines fresh while Army-Navy week is current.
    if (week.seasonType === "regular" && week.weekNumber >= 15) {
      const bowls = await prisma.week.findFirst({ where: { season: week.season, seasonType: "postseason" } });
      if (bowls && !bowls.isCurrent) await refreshWeek(bowls.id).catch((err) => console.error("bowl refresh failed", err));
    }

    // Grade games left over in weeks that are no longer current.
    const stragglers = await prisma.week.findMany({
      where: {
        id: { not: week.id },
        games: { some: { status: { not: "final" }, startDate: { lt: new Date(Date.now() - 4 * 3600_000) } } },
      },
      select: { id: true },
    });
    for (const w of stragglers) await pullResults(w.id);

    const current = await prisma.week.findFirst({ where: { isCurrent: true } });
    const model = await runModel([week.id, ...(current && current.id !== week.id ? [current.id] : [])]);

    revalidatePath("/");
    revalidatePath("/model");
    return NextResponse.json({ ...result, advanced, model });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
