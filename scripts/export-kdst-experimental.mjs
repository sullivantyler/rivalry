import { readFile, writeFile } from 'node:fs/promises';

const scoringSignature = settings => JSON.stringify(Object.entries(settings || {}).sort(([a], [b]) => a.localeCompare(b)));

const snapshot = JSON.parse(await readFile('reports/kdst-week14-rankings.json', 'utf8'));
const walkforward = JSON.parse(await readFile('reports/kdst-joint-fantasy-walkforward.json', 'utf8'));
const records = snapshot.records.filter((row) => row.capturedBeforeKickoff && row.kickoff > row.capturedAt);
if (!records.length || records.length !== snapshot.records.length) {
  throw new Error('Refusing to publish a snapshot with missing or post-kickoff records.');
}

const output = {
  season: snapshot.season,
  week: snapshot.week,
  capturedAt: snapshot.asOf,
  status: snapshot.status,
  modelVersion: walkforward.version,
  scoring: {
    settings: walkforward.scoring.settings,
    signature: scoringSignature(walkforward.scoring.settings),
  },
  marketGamesUsed: snapshot.usedTimestampedMarkets,
  weatherInputsUsed: false,
  historicalValidation: {
    season: 2026,
    scoringLeague: 'Archived Sleeper scoring rules',
    positions: Object.fromEntries(['DEF', 'KTeam'].map((position) => {
      const heldout = walkforward.fantasyAccuracy[position]['2026'];
      const adaptive = walkforward.adaptiveAccuracy[position].bySeason['2026'];
      return [position, {
        sampleN: heldout.sampleN,
        joint: heldout.jointDrive,
        v1: heldout.v1,
        adaptive,
      }];
    })),
  },
  records: records.map((row) => ({
    season: row.season,
    week: row.week,
    gameId: row.gameId,
    team: row.team,
    opponent: row.opponent,
    kickoff: row.kickoff,
    capturedAt: row.capturedAt,
    modelVersion: row.modelVersion,
    marketUsed: row.marketUsed,
    DEF: row.DEF,
    DEFV1: row.DEFV1,
    DEFAdaptive: row.DEFAdaptive,
    KTeam: row.KTeam,
    KTeamV1: row.KTeamV1,
    KTeamAdaptive: row.KTeamAdaptive,
    kicker: row.K ? {
      player: row.K.player,
      gsisId: row.K.gsisId,
      availability: row.K.availability,
      points: row.K.points,
      p10: row.K.p10,
      p90: row.K.p90,
      expectedStats: row.K.expectedStats,
    } : null,
  })),
};

await writeFile('dist/data/kdst-experimental.json', JSON.stringify(output));
console.log(JSON.stringify({ season: output.season, week: output.week, records: output.records.length,
  scoringLeague: output.scoring.leagueName, marketGamesUsed: output.marketGamesUsed }));
