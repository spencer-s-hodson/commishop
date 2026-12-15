import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  allPlayWinPctByTeam,
  computePowerRankings,
  deriveWeekScores,
  minMaxNormalize,
  type PowerRankingWeeklyResult,
} from "@/server/espn/power-rankings";

describe("minMaxNormalize", () => {
  it("maps min to 0 and max to 1", () => {
    assert.equal(minMaxNormalize([10, 20, 30], 10), 0);
    assert.equal(minMaxNormalize([10, 20, 30], 30), 1);
    assert.equal(minMaxNormalize([10, 20, 30], 20), 0.5);
  });

  it("returns 0.5 when all values are equal", () => {
    assert.equal(minMaxNormalize([5, 5, 5], 5), 0.5);
  });
});

describe("computePowerRankings", () => {
  it("ranks undefeated soft-schedule team below a tested high scorer", () => {
    // A: 2-0 vs weak D/E (low SOS), modest scoring
    // B: 1-1 vs strong A/C, high scoring
    // C: 1-1 mid
    // D, E: 0-2 punching bags
    const teams = [
      { teamId: 1 },
      { teamId: 2 },
      { teamId: 3 },
      { teamId: 4 },
      { teamId: 5 },
    ];
    const results: PowerRankingWeeklyResult[] = [
      // Week 1: A beats D, B beats C, E loses to… wait need pairs
      // A 120 vs D 80
      { period: 1, teamId: 1, opponentId: 4, score: 120, mov: 40 },
      { period: 1, teamId: 4, opponentId: 1, score: 80, mov: -40 },
      // B 150 vs C 140
      { period: 1, teamId: 2, opponentId: 3, score: 150, mov: 10 },
      { period: 1, teamId: 3, opponentId: 2, score: 140, mov: -10 },
      // Week 2: A beats E, B loses to C (but both score high)
      { period: 2, teamId: 1, opponentId: 5, score: 115, mov: 35 },
      { period: 2, teamId: 5, opponentId: 1, score: 80, mov: -35 },
      { period: 2, teamId: 2, opponentId: 3, score: 155, mov: -5 },
      { period: 2, teamId: 3, opponentId: 2, score: 160, mov: 5 },
    ];

    const rankings = computePowerRankings(teams, results);
    const byId = Object.fromEntries(rankings.map((row) => [row.teamId, row]));

    assert.equal(byId[1]!.wins, 2);
    assert.equal(byId[1]!.losses, 0);
    assert.ok(byId[1]!.sos < byId[2]!.sos);
    // High-scoring B should outrank soft-schedule A despite a worse record —
    // all-play + PF expose A's 1/3 weekly all-play.
    assert.ok(
      byId[2]!.rank <= byId[1]!.rank,
      `expected B rank (${byId[2]!.rank}) <= A rank (${byId[1]!.rank})`,
    );
  });

  it("rewards high points for over tiny margins", () => {
    const teams = [{ teamId: 1 }, { teamId: 2 }, { teamId: 3 }, { teamId: 4 }];
    const results: PowerRankingWeeklyResult[] = [
      // A barely beats B but both score huge; C squeaks past D with low scores
      { period: 1, teamId: 1, opponentId: 2, score: 700, mov: 5 },
      { period: 1, teamId: 2, opponentId: 1, score: 695, mov: -5 },
      { period: 1, teamId: 3, opponentId: 4, score: 400, mov: 20 },
      { period: 2, teamId: 4, opponentId: 3, score: 380, mov: -20 },
    ];

    const rankings = computePowerRankings(teams, results);
    const byId = Object.fromEntries(rankings.map((row) => [row.teamId, row]));

    // A wins + huge PF should beat C's win with low PF
    assert.ok(byId[1]!.rank < byId[3]!.rank);
    // B (lost but scored 695) should outrank low-scoring winner C
    assert.ok(byId[2]!.rank < byId[3]!.rank);
  });

  it("week 1: a loser with the 2nd-best score outranks a low-scoring winner", () => {
    // 6 teams, one week. Scores: A 180 (beat B), B 175 (lost to A),
    // C 120 (beat D 110), E 150 (beat F 100). C won with the 4th-best score.
    const teams = [1, 2, 3, 4, 5, 6].map((teamId) => ({ teamId }));
    const results: PowerRankingWeeklyResult[] = [
      { period: 1, teamId: 1, opponentId: 2, score: 180, mov: 5 },
      { period: 1, teamId: 2, opponentId: 1, score: 175, mov: -5 },
      { period: 1, teamId: 3, opponentId: 4, score: 120, mov: 10 },
      { period: 1, teamId: 4, opponentId: 3, score: 110, mov: -10 },
      { period: 1, teamId: 5, opponentId: 6, score: 150, mov: 50 },
      { period: 1, teamId: 6, opponentId: 5, score: 100, mov: -50 },
    ];

    const rankings = computePowerRankings(teams, results);
    const byId = Object.fromEntries(rankings.map((row) => [row.teamId, row]));

    assert.ok(byId[2]!.rank < byId[3]!.rank);
    // Losing to the top scorer is a tougher schedule than losing to C.
    assert.ok(byId[2]!.sos > byId[4]!.sos);
  });
});

/** Weekly H2H pairs → both sides' results. */
function games(
  pairs: Array<
    [period: number, a: number, aScore: number, b: number, bScore: number]
  >,
): PowerRankingWeeklyResult[] {
  return pairs.flatMap(([period, a, aScore, b, bScore]) => [
    { period, teamId: a, opponentId: b, score: aScore, mov: aScore - bScore },
    { period, teamId: b, opponentId: a, score: bScore, mov: bScore - aScore },
  ]);
}

describe("computePowerRankings — fairness to strong records", () => {
  it("winning a game never lowers a team's SOS", () => {
    const teams = [1, 2, 3, 4].map((teamId) => ({ teamId }));
    const base: Array<[number, number, number, number, number]> = [
      [1, 1, 100, 2, 90],
      [1, 3, 95, 4, 85],
      [2, 1, 100, 3, 92],
      [2, 2, 96, 4, 88],
    ];
    // Same opponent scores; team 1 now loses week 2 instead of winning.
    const lost = base.map((row) =>
      row[0] === 2 && row[1] === 1
        ? ([2, 1, 80, 3, 92] as [number, number, number, number, number])
        : row,
    );

    const won = computePowerRankings(teams, games(base)).find(
      (row) => row.teamId === 1,
    )!;
    const lostRow = computePowerRankings(teams, games(lost)).find(
      (row) => row.teamId === 1,
    )!;

    assert.equal(won.wins, 2);
    assert.equal(lostRow.wins, 1);
    assert.equal(won.sos, lostRow.sos);
  });

  it("a much better record wins when scoring is nearly tied", () => {
    // Teams 1 and 2 never meet and trade the higher score week to week;
    // team 2 edges season points. Team 1 goes 7-1; team 2 goes 4-4 against
    // tougher draws.
    const teams = [1, 2, 3, 4].map((teamId) => ({ teamId }));
    const pairs: Array<[number, number, number, number, number]> = [];
    for (let week = 1; week <= 8; week++) {
      const even = week % 2 === 0;
      pairs.push([week, 1, even ? 103 : 100, 3, week === 8 ? 110 : 90]);
      pairs.push([week, 2, 102, 4, even ? 105 : 95]);
    }

    const rankings = computePowerRankings(teams, games(pairs));
    const byId = Object.fromEntries(rankings.map((row) => [row.teamId, row]));

    assert.equal(byId[1]!.wins, 7);
    assert.equal(byId[2]!.wins, 4);
    assert.ok(byId[2]!.avgScore > byId[1]!.avgScore);
    assert.equal(byId[1]!.rank, 1);
  });

  it("recent form breaks a tie between equal season résumés", () => {
    // Teams 1 and 2: same record, same season points. Team 1 started hot,
    // team 2 is hot now.
    const teams = [1, 2, 3, 4].map((teamId) => ({ teamId }));
    const team1 = [130, 130, 130, 90, 90, 90];
    const team2 = [90, 90, 90, 130, 130, 130];
    const pairs: Array<[number, number, number, number, number]> =
      team1.flatMap((score, index) => [
        [index + 1, 1, score, 3, 80] as [
          number,
          number,
          number,
          number,
          number,
        ],
        [index + 1, 2, team2[index]!, 4, 80] as [
          number,
          number,
          number,
          number,
          number,
        ],
      ]);

    const rankings = computePowerRankings(teams, games(pairs));
    const byId = Object.fromEntries(rankings.map((row) => [row.teamId, row]));

    assert.equal(byId[1]!.avgScore, byId[2]!.avgScore);
    assert.ok(byId[2]!.rank < byId[1]!.rank);
  });
});

describe("allPlayWinPctByTeam", () => {
  it("scores each week against every other team", () => {
    const allPlay = allPlayWinPctByTeam([
      { period: 1, teamId: 1, opponentId: 2, score: 100, mov: 10 },
      { period: 1, teamId: 2, opponentId: 1, score: 90, mov: -10 },
      { period: 1, teamId: 3, opponentId: 4, score: 95, mov: 15 },
      { period: 1, teamId: 4, opponentId: 3, score: 80, mov: -15 },
      { period: 2, teamId: 1, opponentId: 3, score: 50, mov: -10 },
      { period: 2, teamId: 3, opponentId: 1, score: 60, mov: 10 },
    ]);
    // Week 1: 3/3. Week 2: 0/1. Average 0.5.
    assert.equal(allPlay.get(1), 0.5);
    assert.equal(allPlay.get(2), 1 / 3);
    assert.equal(allPlay.get(4), 0);
  });

  it("can measure the field without one team", () => {
    const allPlay = allPlayWinPctByTeam(
      [
        { period: 1, teamId: 1, opponentId: 2, score: 100, mov: 10 },
        { period: 1, teamId: 2, opponentId: 1, score: 90, mov: -10 },
        { period: 1, teamId: 3, opponentId: 4, score: 95, mov: 15 },
        { period: 1, teamId: 4, opponentId: 3, score: 80, mov: -15 },
      ],
      1,
    );
    assert.equal(allPlay.has(1), false);
    assert.equal(allPlay.get(3), 1);
    assert.equal(allPlay.get(2), 0.5);
  });
});

describe("deriveWeekScores", () => {
  it("backs a single week out of season averages", () => {
    const scores = deriveWeekScores(
      [
        { teamId: 1, avgScore: 1100 },
        { teamId: 2, avgScore: 1000 },
      ],
      [
        { teamId: 1, avgScore: 1000 },
        { teamId: 2, avgScore: 1050 },
      ],
      3,
    );
    // Team 1: 3300 − 2000 = 1300. Team 2: 3000 − 2100 = 900.
    assert.equal(scores.get(1), 1300);
    assert.equal(scores.get(2), 900);
  });

  it("uses the average itself in week 1 and null without a prior week", () => {
    assert.equal(
      deriveWeekScores([{ teamId: 1, avgScore: 987.6 }], null, 1).get(1),
      987.6,
    );
    assert.equal(
      deriveWeekScores([{ teamId: 1, avgScore: 1000 }], null, 4).get(1),
      null,
    );
    assert.equal(
      deriveWeekScores([{ teamId: 1, avgScore: 0 }], null, 0).get(1),
      null,
    );
  });
});
