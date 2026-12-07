import { prisma } from "@/lib/prisma";
import { gradePick } from "@/lib/grade";

/**
 * Marks a game final with its score and grades every pick on it against the
 * line the game was frozen at. Safe to call from several places at once: only
 * the first caller to claim the game does the grading.
 */
export async function finalizeGame(gameId: number, homeScore: number, awayScore: number): Promise<boolean> {
  const claimed = await prisma.game.updateMany({
    where: { id: gameId, status: { not: "final" } },
    data: { status: "final", homeScore, awayScore },
  });
  if (claimed.count === 0) return false;

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: { spread: true, overUnder: true, picks: true },
  });
  for (const pick of game?.picks ?? []) {
    const isCorrect = gradePick({
      betType: pick.betType,
      side: pick.side,
      homeScore,
      awayScore,
      spread: game!.spread,
      overUnder: game!.overUnder,
    });
    await prisma.pick.update({ where: { id: pick.id }, data: { isCorrect } });
  }
  return true;
}
