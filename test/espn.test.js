const test = require("node:test");
const assert = require("node:assert/strict");
const { getMatchData, buildPortalAnalysis, recentForm, sameTeam } = require("../src/providers/espn");

function summaryFixture() {
  return {
    lastFiveGames: [
      { team: { id: "10", displayName: "Team A" }, events: [
        { homeTeamId: "10", awayTeamId: "1", homeTeamScore: "2", awayTeamScore: "0" },
        { homeTeamId: "2", awayTeamId: "10", homeTeamScore: "1", awayTeamScore: "2" },
        { homeTeamId: "10", awayTeamId: "3", homeTeamScore: "1", awayTeamScore: "1" },
        { homeTeamId: "4", awayTeamId: "10", homeTeamScore: "0", awayTeamScore: "1" },
        { homeTeamId: "10", awayTeamId: "5", homeTeamScore: "3", awayTeamScore: "1" }
      ]},
      { team: { id: "20", displayName: "Team B" }, events: [
        { homeTeamId: "20", awayTeamId: "6", homeTeamScore: "0", awayTeamScore: "2" },
        { homeTeamId: "7", awayTeamId: "20", homeTeamScore: "2", awayTeamScore: "1" },
        { homeTeamId: "20", awayTeamId: "8", homeTeamScore: "1", awayTeamScore: "1" },
        { homeTeamId: "9", awayTeamId: "20", homeTeamScore: "3", awayTeamScore: "0" },
        { homeTeamId: "20", awayTeamId: "11", homeTeamScore: "2", awayTeamScore: "1" }
      ]}
    ],
    standings: { groups: [{ standings: { entries: [
      { team: "Team A", stats: [
        { name: "rank", value: 2 }, { name: "points", value: 20 },
        { name: "gamesPlayed", value: 10 }, { name: "pointDifferential", value: 12 }
      ]},
      { team: "Team B", stats: [
        { name: "rank", value: 8 }, { name: "points", value: 13 },
        { name: "gamesPlayed", value: 10 }, { name: "pointDifferential", value: -2 }
      ]}
    ]}}]}
  };
}

test("normalizes team names for portal matching", () => {
  assert.equal(sameTeam("Bayern München", "Bayern Munich"), true);
  assert.equal(sameTeam("FC Barcelona", "Barcelona"), true);
});

test("calculates recent form from ESPN team results", () => {
  const form = recentForm(summaryFixture().lastFiveGames[0]);
  assert.equal(form.matches, 5);
  assert.equal(form.wins, 4);
  assert.equal(form.draws, 1);
  assert.equal(form.losses, 0);
  assert.equal(form.points, 13);
  assert.equal(form.goalsFor, 1.8);
  assert.equal(form.goalsAgainst, 0.6);
});

test("builds an explanatory analysis from recent form and standings", () => {
  const analysis = buildPortalAnalysis(summaryFixture(), "Team A", "Team B");
  assert.equal(analysis.status, "portal_based");
  assert.match(analysis.scenario, /favorece al local/);
  assert.match(analysis.factors.join(" "), /Team A está 2º/);
  assert.match(analysis.factors.join(" "), /Team B está 8º/);
  assert.equal(analysis.confidence, "media");
});

test("maps Liga BetPlay to ESPN Colombia Primera A", async () => {
  let requestedUrl = "";
  const fetchImpl = async url => {
    requestedUrl = String(url);
    return { ok: true, json: async () => ({ events: [] }) };
  };
  await getMatchData({ date: "2026-12-09", competition: { leagueId: 239 },
    homeTeam: "Atlético Nacional", awayTeam: "Once Caldas", fetchImpl });
  assert.match(requestedUrl, /soccer\/col\.1\/scoreboard\?dates=20261209$/);
});

test("finds the Promiedos match in ESPN and loads its free summary", async () => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(String(url));
    const payload = String(url).includes("/scoreboard?")
      ? { events: [{ id: "123", competitions: [{ competitors: [
          { homeAway: "home", team: { displayName: "Team A" } },
          { homeAway: "away", team: { displayName: "Team B" } }
        ]}] }] }
      : summaryFixture();
    return { ok: true, json: async () => payload };
  };
  const result = await getMatchData({
    date: "2026-12-09", competition: { leagueId: 2 },
    homeTeam: "Team A", awayTeam: "Team B", fetchImpl
  });
  assert.equal(result.status, "available");
  assert.equal(result.eventId, "123");
  assert.equal(result.analysis.status, "portal_based");
  assert.equal(calls.length, 2);
});
