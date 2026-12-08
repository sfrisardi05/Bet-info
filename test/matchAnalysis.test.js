const test = require("node:test");
const assert = require("node:assert/strict");
const { summarizeRecentFixtures, buildMatchAnalysis } = require("../src/analysis/matchAnalysis");

function fixture(teamHome, teamAway, goalsHome, goalsAway, day) {
  return {
    fixture: { date: `2026-12-${String(day).padStart(2, "0")}T20:00:00+00:00`, status: { short: "FT" } },
    teams: { home: { id: teamHome }, away: { id: teamAway } },
    goals: { home: goalsHome, away: goalsAway }
  };
}

test("summarizes recent form and goals from the team's perspective", () => {
  const games = [
    fixture(1, 2, 2, 0, 1),
    fixture(3, 1, 1, 1, 2),
    fixture(1, 4, 0, 1, 3)
  ];
  const summary = summarizeRecentFixtures(games, 1);
  assert.equal(summary.matches, 3);
  assert.equal(summary.goalsFor, 1);
  assert.equal(summary.goalsAgainst, 0.67);
  assert.equal(summary.wins, 1);
  assert.equal(summary.draws, 1);
  assert.equal(summary.losses, 1);
});

test("estimates 1X2, goals and likely scores when both teams have enough data", () => {
  const home = [
    fixture(1, 3, 2, 0, 1), fixture(4, 1, 1, 1, 2), fixture(1, 5, 3, 1, 3)
  ];
  const away = [
    fixture(2, 6, 0, 1, 1), fixture(7, 2, 2, 2, 2), fixture(2, 8, 1, 0, 3)
  ];
  const result = buildMatchAnalysis(home, away, 1, 2);
  assert.equal(result.status, "estimated");
  assert.equal(result.outcomes.length, 3);
  assert.ok(result.outcomes.every(x => x.probability >= 0 && x.probability <= 100));
  assert.equal(result.likelyScores.length, 3);
});

test("uses available recent form while keeping the confidence low", () => {
  const result = buildMatchAnalysis([fixture(1, 2, 1, 0, 1)], [fixture(3, 2, 0, 1, 2)], 1, 2);
  assert.equal(result.status, "estimated");
  assert.equal(result.confidence, "baja");
  assert.equal(result.outcomes.length, 3);
});
