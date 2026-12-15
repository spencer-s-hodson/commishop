/**
 * Fantasy basketball power rankings.
 *
 * Weighted blend of league z-scores (every factor scaled the same way, so the
 * weights below are the weights you actually get):
 * - Record (H2H win%) — wins still matter most
 * - All-play win% (each week, record vs every other team's score — strips
 *   matchup luck, e.g. a 2nd-best score that lost to the 1st)
 * - Recent form (avg points over the last few matchup periods — lets hot and
 *   cold streaks move teams)
 * - Season scoring (average weekly points for)
 *
 * Strength of schedule is reported for context but is NOT in the formula.
 * In a points league your opponent can't change your score, and all-play
 * already removes schedule luck — so SOS would only double-count luck. The
 * reported SOS is record-neutral: each opponent's all-play win% with the
 * ranked team's own scores removed, so winning never lowers your SOS.
 *
 * Margin of victory is intentionally unused: fantasy "defense" isn't a thing —
 * PA / opponent quality is about who you faced, not stopping them.
 */

export type PowerRankingWeeklyResult = {
  /** Matchup period (week) — groups scores for all-play. */
  period: number;
  teamId: number;
  opponentId: number;
  /** Points scored (or category wins in cats leagues). */
  score: number;
  /** Margin of victory (score − opponent score). Kept for schedule context only. */
  mov: number;
};

export type PowerRankingTeamInput = {
  teamId: number;
};

export type PowerRankingComputed = {
  teamId: number;
  rank: number;
  /** 0–1; 0.5 is a league-average team. */
  powerScore: number;
  /**
   * Avg opponent all-play win% (0–1), excluding comparisons against this
   * team. Higher = tougher schedule. Context only — not in powerScore.
   */
  sos: number;
  avgScore: number;
  /** Retained for storage/compat; not used in the power formula. */
  avgMov: number;
  weeksPlayed: number;
  wins: number;
  losses: number;
  ties: number;
};

export const POWER_WEIGHTS = {
  record: 0.35,
  allPlay: 0.25,
  recentForm: 0.25,
  seasonScoring: 0.15,
} as const;

/** Matchup periods that count as "recent form". */
export const RECENT_FORM_PERIODS = 3;

function winPct(wins: number, losses: number, ties: number) {
  const games = wins + losses + ties;
  if (games === 0) return 0;
  return (wins + ties * 0.5) / games;
}

function mean(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Map value into [0, 1] within the league distribution. Flat → 0.5. */
export function minMaxNormalize(values: number[], value: number): number {
  if (values.length === 0) return 0.5;
  let min = values[0]!;
  let max = values[0]!;
  for (const entry of values) {
    if (entry < min) min = entry;
    if (entry > max) max = entry;
  }
  if (max === min) return 0.5;
  return (value - min) / (max - min);
}

/** Standard score within the league distribution. Flat → 0. */
export function zScore(values: number[], value: number): number {
  if (values.length === 0) return 0;
  const avg = mean(values);
  const variance = mean(values.map((entry) => (entry - avg) ** 2));
  if (variance === 0) return 0;
  return (value - avg) / Math.sqrt(variance);
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 erf approximation). */
function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 +
      t *
        (-0.284496736 +
          t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

function recordFromResults(teamResults: PowerRankingWeeklyResult[]) {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (const result of teamResults) {
    if (result.mov > 0) wins += 1;
    else if (result.mov < 0) losses += 1;
    else ties += 1;
  }
  return { wins, losses, ties };
}

/**
 * All-play win% per team: each week, a team "plays" every other team that
 * reported a score that week (ties count half), averaged across weeks.
 *
 * `excludeTeamId` drops that team from the field, so an opponent's all-play
 * can be measured without the games it "played" against the ranked team.
 */
export function allPlayWinPctByTeam(
  results: PowerRankingWeeklyResult[],
  excludeTeamId?: number,
): Map<number, number> {
  const field =
    excludeTeamId == null
      ? results
      : results.filter((result) => result.teamId !== excludeTeamId);

  const scoresByPeriod = new Map<number, number[]>();
  for (const result of field) {
    const list = scoresByPeriod.get(result.period) ?? [];
    list.push(result.score);
    scoresByPeriod.set(result.period, list);
  }

  const weeklyPctsByTeam = new Map<number, number[]>();
  for (const result of field) {
    const weekScores = scoresByPeriod.get(result.period) ?? [];
    const opponents = weekScores.length - 1;
    if (opponents <= 0) continue;
    let wins = 0;
    for (const score of weekScores) {
      if (score < result.score) wins += 1;
      else if (score === result.score) wins += 0.5;
    }
    // Own score counted as a tie above — remove it.
    wins -= 0.5;
    const list = weeklyPctsByTeam.get(result.teamId) ?? [];
    list.push(wins / opponents);
    weeklyPctsByTeam.set(result.teamId, list);
  }

  const allPlay = new Map<number, number>();
  for (const [teamId, pcts] of weeklyPctsByTeam) {
    allPlay.set(teamId, mean(pcts));
  }
  return allPlay;
}

/**
 * Compute power rankings from weekly H2H results.
 * Teams with no games still appear (zeros); sort is by powerScore desc.
 */
export function computePowerRankings(
  teams: PowerRankingTeamInput[],
  results: PowerRankingWeeklyResult[],
): PowerRankingComputed[] {
  const teamIds = [...teams.map((team) => team.teamId)].sort((a, b) => a - b);

  const resultsByTeam = new Map<number, PowerRankingWeeklyResult[]>();
  for (const result of results) {
    const list = resultsByTeam.get(result.teamId) ?? [];
    list.push(result);
    resultsByTeam.set(result.teamId, list);
  }

  const allPlayByTeam = allPlayWinPctByTeam(results);
  const recentPeriods = new Set(
    [...new Set(results.map((result) => result.period))]
      .sort((a, b) => b - a)
      .slice(0, RECENT_FORM_PERIODS),
  );

  const stats = teamIds.map((teamId) => {
    const teamResults = resultsByTeam.get(teamId) ?? [];
    const weeksPlayed = teamResults.length;
    const record = recordFromResults(teamResults);
    const avgScore = mean(teamResults.map((row) => row.score));
    const avgMov = mean(teamResults.map((row) => row.mov));
    const recentScore = mean(
      teamResults
        .filter((row) => recentPeriods.has(row.period))
        .map((row) => row.score),
    );

    // Record-neutral SOS: opponent strength measured without this team.
    const allPlayWithoutTeam =
      teamResults.length > 0 ? allPlayWinPctByTeam(results, teamId) : null;
    const sos = mean(
      teamResults.map((row) => allPlayWithoutTeam?.get(row.opponentId) ?? 0),
    );

    return {
      teamId,
      ...record,
      winPct: winPct(record.wins, record.losses, record.ties),
      allPlayPct: allPlayByTeam.get(teamId) ?? 0,
      avgScore,
      recentScore,
      avgMov,
      sos,
      weeksPlayed,
    };
  });

  const column = (pick: (row: (typeof stats)[number]) => number) =>
    stats.map(pick);
  const winPcts = column((row) => row.winPct);
  const allPlays = column((row) => row.allPlayPct);
  const recentScores = column((row) => row.recentScore);
  const avgScores = column((row) => row.avgScore);

  const computed = stats.map((row) => {
    const composite =
      POWER_WEIGHTS.record * zScore(winPcts, row.winPct) +
      POWER_WEIGHTS.allPlay * zScore(allPlays, row.allPlayPct) +
      POWER_WEIGHTS.recentForm * zScore(recentScores, row.recentScore) +
      POWER_WEIGHTS.seasonScoring * zScore(avgScores, row.avgScore);

    return {
      teamId: row.teamId,
      rank: 0,
      powerScore: Number(normalCdf(composite).toFixed(4)),
      sos: Number(row.sos.toFixed(4)),
      avgScore: row.avgScore,
      avgMov: row.avgMov,
      weeksPlayed: row.weeksPlayed,
      wins: row.wins,
      losses: row.losses,
      ties: row.ties,
      allPlayPct: row.allPlayPct,
      winPct: row.winPct,
    };
  });

  computed.sort((a, b) => {
    if (b.powerScore !== a.powerScore) return b.powerScore - a.powerScore;
    if (b.winPct !== a.winPct) return b.winPct - a.winPct;
    if (b.allPlayPct !== a.allPlayPct) return b.allPlayPct - a.allPlayPct;
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    return a.teamId - b.teamId;
  });

  return computed.map(
    ({ allPlayPct: _allPlayPct, winPct: _winPct, ...row }, index) => ({
      ...row,
      rank: index + 1,
    }),
  );
}

/** @deprecated Kept for older tests / imports — win-matrix helpers no longer drive rankings. */
export function squareMatrix(matrix: number[][]): number[][] {
  const n = matrix.length;
  const result: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 0),
  );
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        sum += (matrix[i]?.[k] ?? 0) * (matrix[k]?.[j] ?? 0);
      }
      result[i]![j] = sum;
    }
  }
  return result;
}

/** @deprecated */
export function addMatrix(a: number[][], b: number[][]): number[][] {
  const n = a.length;
  const result: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 0),
  );
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      result[i]![j] = (a[i]?.[j] ?? 0) + (b[i]?.[j] ?? 0);
    }
  }
  return result;
}

/** @deprecated */
export function twoStepDominance(winMatrix: number[][]): number[] {
  const combined = addMatrix(squareMatrix(winMatrix), winMatrix);
  return combined.map((row) => row.reduce((sum, value) => sum + value, 0));
}

/** @deprecated */
export function buildWinMatrix(
  teamIds: number[],
  results: PowerRankingWeeklyResult[],
): number[][] {
  const indexById = new Map(teamIds.map((id, index) => [id, index]));
  const n = teamIds.length;
  const winMatrix: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 0),
  );
  for (const result of results) {
    if (result.mov <= 0) continue;
    const i = indexById.get(result.teamId);
    const j = indexById.get(result.opponentId);
    if (i == null || j == null) continue;
    winMatrix[i]![j] = (winMatrix[i]![j] ?? 0) + 1;
  }
  return winMatrix;
}

/**
 * Each team's score in matchup period `throughPeriod` alone, derived from
 * stored season averages: avg(N)·N − avg(N−1)·(N−1). Uses matchup results
 * (not ESPN's live PF total), so it matches what each week actually scored.
 * Returns null per team when the prior week's average isn't available.
 */
export function deriveWeekScores(
  current: Array<{ teamId: number; avgScore: number }>,
  previous: Array<{ teamId: number; avgScore: number }> | null,
  throughPeriod: number,
): Map<number, number | null> {
  const prior = new Map(
    (previous ?? []).map((entry) => [entry.teamId, entry.avgScore]),
  );
  return new Map(
    current.map((entry) => {
      if (throughPeriod < 1) return [entry.teamId, null];
      if (throughPeriod === 1) {
        return [entry.teamId, round1(entry.avgScore)];
      }
      const before = prior.get(entry.teamId);
      if (before == null) return [entry.teamId, null];
      const score =
        entry.avgScore * throughPeriod - before * (throughPeriod - 1);
      return [entry.teamId, Number.isFinite(score) ? round1(score) : null];
    }),
  );
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}
