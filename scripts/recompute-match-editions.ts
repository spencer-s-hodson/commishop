/**
 * Recompute every published Match edition with the current power formula,
 * in place. Preseason editions are never touched (they come from ESPN's
 * draft-day projected rank, not the formula).
 *
 * Only formula outputs change: rank, previousRank, powerScore, dominance
 * (SOS), avgScore, avgMov. Stored wins/losses/PF/PA stay as they were when
 * each edition locked — ESPN only exposes *current* season totals, so
 * re-publishing from scratch would stamp today's record on old weeks.
 *
 *   # dry run (prints new vs old ranks, writes nothing)
 *   npx tsx --import ./scripts/stub-server-only-loader.mjs scripts/recompute-match-editions.ts
 *   # apply: update ranks and clear match blurbs
 *   npx tsx --import ./scripts/stub-server-only-loader.mjs scripts/recompute-match-editions.ts --apply
 *
 * Cleared blurbs are rewritten by the deployed app the next time each edition
 * is opened (ensureEditionBlurbs on read), so this script needs only
 * DATABASE_URL — not the OpenAI key. Old editions are written without current
 * roster/injury context; the latest keeps it.
 */
import { and, asc, eq } from "drizzle-orm";

import { db } from "@/server/db";
import { powerRankingEdition, powerRankingEntry } from "@/server/db/schema";
import { fetchEspnPowerRankings } from "@/server/espn/power-feed";
import { MOCK_MATCHUP_PERIOD_BASE } from "@/server/espn/power-ranking-mock";

const apply = process.argv.includes("--apply");

async function main() {
  const leagues = await db.query.fantasyLeague.findMany();

  for (const league of leagues) {
    const editions = await db.query.powerRankingEdition.findMany({
      where: eq(powerRankingEdition.fantasyLeagueId, league.id),
      with: { entries: { orderBy: [asc(powerRankingEntry.rank)] } },
    });
    const preseason = editions.find((edition) => edition.kind === "preseason");
    const matches = editions
      .filter(
        (edition) =>
          edition.kind === "match" &&
          (edition.matchupPeriodId ?? 0) >= 1 &&
          (edition.matchupPeriodId ?? 0) < MOCK_MATCHUP_PERIOD_BASE,
      )
      .sort((a, b) => (a.matchupPeriodId ?? 0) - (b.matchupPeriodId ?? 0));

    console.log(
      `\n=== ${league.name} — ${matches.length} match editions${apply ? "" : " (dry run)"} ===`,
    );

    let priorRanks = new Map(
      (preseason?.entries ?? []).map((entry) => [entry.teamId, entry.rank]),
    );

    for (const edition of matches) {
      const power = await fetchEspnPowerRankings(
        league.espnLeagueId,
        league.seasonYear,
        { espnS2: league.espnS2, swid: league.swid },
        { throughMatchupPeriod: edition.throughMatchupPeriod },
      );
      const byTeam = new Map(power.rankings.map((row) => [row.teamId, row]));
      const missing = edition.entries.filter(
        (entry) => !byTeam.has(entry.teamId),
      );
      if (missing.length > 0) {
        throw new Error(
          `${edition.label}: no recomputed row for teams ${missing.map((m) => m.teamId).join(", ")}`,
        );
      }

      console.log(`\n${edition.label}`);
      const rows = [...edition.entries].sort(
        (a, b) => byTeam.get(a.teamId)!.rank - byTeam.get(b.teamId)!.rank,
      );
      for (const entry of rows) {
        const next = byTeam.get(entry.teamId)!;
        const move = entry.rank - next.rank;
        console.log(
          `  ${String(next.rank).padStart(2)}. ${entry.name.padEnd(30)} ${entry.wins}-${entry.losses}${entry.ties ? `-${entry.ties}` : ""}  was #${entry.rank}${move ? ` (${move > 0 ? "+" : ""}${move})` : ""}`,
        );
      }

      if (apply) {
        await db.transaction(async (tx) => {
          for (const entry of edition.entries) {
            const next = byTeam.get(entry.teamId)!;
            await tx
              .update(powerRankingEntry)
              .set({
                rank: next.rank,
                previousRank: priorRanks.get(entry.teamId) ?? null,
                powerScore: next.powerScore,
                dominance: next.sos,
                avgScore: next.avgScore,
                avgMov: next.avgMov,
                blurb: null,
              })
              .where(
                and(
                  eq(powerRankingEntry.id, entry.id),
                  eq(powerRankingEntry.editionId, edition.id),
                ),
              );
          }
        });
      }

      priorRanks = new Map(
        edition.entries.map((entry) => [
          entry.teamId,
          byTeam.get(entry.teamId)!.rank,
        ]),
      );
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
