/**
 * The event a showcase game belongs to (conference championship, bowl, playoff,
 * Army-Navy) and its logo, hotlinked from Wikimedia. Matched on CFBD's game
 * note (e.g. "SEC Championship", "Valero Alamo Bowl"). Conference title games use
 * the championship game's own logo where a current one exists, otherwise the
 * conference logo. Events without a current logo fall back to showing their name.
 */
import { cfpRound } from "@/lib/bowlWeeks";

export interface GameEvent {
  name: string;
  logo: string | null;
  /** Playoff round, shown under the logo so those games stand out among the bowls. */
  tag?: string;
}

const ROUND_TAGS = ["", "CFP Round 1", "CFP Quarterfinal", "CFP Semifinal", "CFP Final"];

const CFP_LOGO = "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/College_Football_Playoff_Logo_%282026_Update%29.svg/250px-College_Football_Playoff_Logo_%282026_Update%29.svg.png";
const ARMY_NAVY_LOGO = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Army-Navy_football_game_logo.svg/250px-Army-Navy_football_game_logo.svg.png";

const CONFERENCES: [RegExp, string][] = [
  [/Conference USA/i, "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/CUSA_logo.svg/250px-CUSA_logo.svg.png"],
  [/Sun Belt/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/5/54/Sun_Belt_Conference_Football_Championship.jpg/250px-Sun_Belt_Conference_Football_Championship.jpg"],
  [/Big 12/i, "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Big_12_Conference_%28cropped%29_logo.svg/250px-Big_12_Conference_%28cropped%29_logo.svg.png"],
  [/Pac-12/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/c/ce/Pac-12_2026_Logo.svg/250px-Pac-12_2026_Logo.svg.png"],
  [/Mountain West/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/0/08/Mountain_West_Football_Championship.jpg/250px-Mountain_West_Football_Championship.jpg"],
  [/\bMAC\b|Mid-American/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/b/b0/MAC_Football_Championship.jpg/250px-MAC_Football_Championship.jpg"],
  [/American/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/1/12/American_Athletic_Conference_Football_Championship_Game_Logo.svg/250px-American_Athletic_Conference_Football_Championship_Game_Logo.svg.png"],
  [/\bSEC\b/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/4/44/2026_SEC_Championship_Game_Logo.webp/250px-2026_SEC_Championship_Game_Logo.webp"],
  [/\bACC\b/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/f/f0/ACC_Championship_Game.jpg/250px-ACC_Championship_Game.jpg"],
  [/Big Ten/i, "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Big_Ten_Football_Championship_Game_Logo.svg/250px-Big_Ten_Football_Championship_Game_Logo.svg.png"],
];

const BOWLS: [RegExp, string][] = [
  [/Frisco Football Classic/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/3/34/Frisco_Football_Classic.png/250px-Frisco_Football_Classic.png"],
  [/Cactus Bowl/i, "https://upload.wikimedia.org/wikipedia/en/2/24/Cactus_Bowl_logo.webp"],
  [/San Juan Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/5/51/San_Juan_Bowl_logo.png/250px-San_Juan_Bowl_logo.png"],
  [/Puerto Rico Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/f/fd/Puerto_Rico_Bowl_logo.png/250px-Puerto_Rico_Bowl_logo.png"],
  [/Poinsettia/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/7/78/Poinsettia_Bowl_logo.svg/250px-Poinsettia_Bowl_logo.svg.png"],
  [/Fiesta/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/9/9d/Fiesta_Bowl_Logo.svg/250px-Fiesta_Bowl_Logo.svg.png"],
  [/Cotton Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/3/3b/Cotton_Bowl_logo.svg/250px-Cotton_Bowl_logo.svg.png"],
  [/Peach Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/3/39/Peach_Bowl_logo.svg/250px-Peach_Bowl_logo.svg.png"],
  [/Rose Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a3/Rose_Bowl_Game_logo.svg/250px-Rose_Bowl_Game_logo.svg.png"],
  [/Orange Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/5/51/Orange_Bowl_logo.svg/250px-Orange_Bowl_logo.svg.png"],
  [/Sugar Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/9/98/Sugar_Bowl_Logo.svg/250px-Sugar_Bowl_Logo.svg.png"],
  [/\bLA Bowl/i, "https://upload.wikimedia.org/wikipedia/en/d/dc/LA_Bowl_Logo.png"],
  [/Salute to Veterans/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/f/fd/Salute_to_Veterans_Bowl_logo.webp/250px-Salute_to_Veterans_Bowl_logo.webp"],
  [/\bCure Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/f/fe/CureBowlLogo24.svg/250px-CureBowlLogo24.svg.png"],
  [/68 Ventures/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a3/68_Ventures_Bowl_Logo.png/250px-68_Ventures_Bowl_Logo.png"],
  [/Myrtle Beach/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/9/9f/Myrtle_Beach_Bowl_logo_26.png/250px-Myrtle_Beach_Bowl_logo_26.png"],
  [/Gasparilla/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/d/df/UnionGasparillaBowl.png/250px-UnionGasparillaBowl.png"],
  [/Potato/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/0/0c/Famous_Idaho_Potato_Bowl_Logo.svg/250px-Famous_Idaho_Potato_Bowl_Logo.svg.png"],
  [/Boca Raton/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/e/e0/Cure_Boca_Raton_Bowl_logo.png/250px-Cure_Boca_Raton_Bowl_logo.png"],
  [/New Orleans Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/9/9a/AWM_New_Orleans_Bowl_logo.png/250px-AWM_New_Orleans_Bowl_logo.png"],
  [/Frisco Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/d/d5/Frisco_Bowl_logo_26.png/250px-Frisco_Bowl_logo_26.png"],
  [/Hawai/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/c/c5/Hawaii_Bowl_logo.png/250px-Hawaii_Bowl_logo.png"],
  [/GameAbove/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/b/bd/GameAbove_Sports_Bowl.png/250px-GameAbove_Sports_Bowl.png"],
  [/First Responder/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/9/96/Servpro_First_Responder_Bowl_logo.svg/250px-Servpro_First_Responder_Bowl_logo.svg.png"],
  [/Military Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/c/c1/Military_Bowl_logo.png/250px-Military_Bowl_logo.png"],
  [/Pinstripe/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/d/d7/BadBoyPinstripeBowl.png/250px-BadBoyPinstripeBowl.png"],
  [/Fenway/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/f/f4/WasabiFenwayBowl.png/250px-WasabiFenwayBowl.png"],
  [/Pop-?Tarts/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a7/Pop-Tarts_Bowl.png/250px-Pop-Tarts_Bowl.png"],
  [/Arizona Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a3/Arizona_Bowl_Logo.svg/250px-Arizona_Bowl_Logo.svg.png"],
  [/New Mexico Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/7/7a/New_Mexico_Bowl_logo.png/250px-New_Mexico_Bowl_logo.png"],
  [/Gator Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/8/86/TaxSlayer_Gator_Bowl_logo.svg/250px-TaxSlayer_Gator_Bowl_logo.svg.png"],
  [/Texas Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/4/4e/Texas_Bowl_Logo24.png/250px-Texas_Bowl_Logo24.png"],
  [/Birmingham Bowl/i, "https://upload.wikimedia.org/wikipedia/en/d/da/JLab_Birmingham_Bowl_logo.png"],
  [/Independence Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/9/9e/RadianceIndependenceBowl.png/250px-RadianceIndependenceBowl.png"],
  [/Music City/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a8/Music_City_Bowl_logo.png/250px-Music_City_Bowl_logo.png"],
  [/Alamo Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/d/d6/Valero_Alamo_Bowl_logo.svg/250px-Valero_Alamo_Bowl_logo.svg.png"],
  [/ReliaQuest/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/f/f0/ReliaQuest_Bowl_logo.png/250px-ReliaQuest_Bowl_logo.png"],
  [/\bSun Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/5/51/Old_El_Paso_Sun_Bowl_logo.png/250px-Old_El_Paso_Sun_Bowl_logo.png"],
  [/Citrus Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/6/61/Ethos_Citrus_Bowl.png/250px-Ethos_Citrus_Bowl.png"],
  [/Las Vegas Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/e/e4/Las_Vegas_Bowl_35.png/250px-Las_Vegas_Bowl_35.png"],
  [/Armed Forces/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a0/Lockheed_Martin_Armed_Forces_Bowl_logo.svg/250px-Lockheed_Martin_Armed_Forces_Bowl_logo.svg.png"],
  [/Liberty Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/4/42/AutoZone_Liberty_Bowl_logo.svg/250px-AutoZone_Liberty_Bowl_logo.svg.png"],
  [/Duke'?s Mayo/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/4/4e/Duke%27s_Mayo_Bowl_logo.svg/250px-Duke%27s_Mayo_Bowl_logo.svg.png"],
  [/Holiday Bowl/i, "https://thumb.wikimedia.org/wikipedia/en/thumb/2/22/The_Onion_Holiday_Bowl_logo.png/250px-The_Onion_Holiday_Bowl_logo.png"],
];

const find = (list: [RegExp, string][], note: string) => list.find(([re]) => re.test(note))?.[1] ?? null;

export function gameEvent(
  game: { notes: string | null; homeTeam: string; awayTeam: string },
  week: { weekNumber: number; seasonType: string }
): GameEvent | null {
  const note = game.notes ?? "";
  const postseason = week.seasonType === "postseason";
  const lateSeason = postseason || week.weekNumber >= 13;
  if (!lateSeason) return null;

  if ([game.homeTeam, game.awayTeam].every((t) => t === "Army" || t === "Navy")) {
    return { name: "Army–Navy Game", logo: ARMY_NAVY_LOGO };
  }
  if (/playoff|national championship|\bCFP\b/i.test(note)) {
    // quarterfinals and semifinals are hosted by the New Year's Six bowls, so they use the bowl's logo
    const round = cfpRound(note);
    const bowl = round === 2 || round === 3 ? find(BOWLS, note) : null;
    return { name: note, logo: bowl ?? CFP_LOGO, tag: ROUND_TAGS[round] || undefined };
  }
  if (!postseason) {
    return /championship/i.test(note) ? { name: note, logo: find(CONFERENCES, note) } : null;
  }
  return { name: note || "Bowl game", logo: find(BOWLS, note) };
}
