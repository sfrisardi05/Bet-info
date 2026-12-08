const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMatchPreview } = require("../src/matchPreview");

test("uses API lineup and injury data when available without portal fallback", async () => {
  let portalCalled = false;
  const result = await buildMatchPreview({
    fixtureId: 123,
    competition: { leagueId: 39 },
    homeTeam: "Team A",
    awayTeam: "Team B",
    providers: {
      getLineups: async () => ({ data: [{ team: "Team A", startXI: [] }] }),
      getInjuries: async () => ({ data: [{ player: "Player A" }] }),
      searchLineupNews: async () => {
        portalCalled = true;
        return { items: [] };
      }
    }
  });

  assert.equal(result.lineup.status, "available_from_api");
  assert.equal(result.injuries.status, "available_from_api");
  assert.equal(portalCalled, false);
});

test("searches free portals when API has no lineup or injury data", async () => {
  let portalCalled = false;
  const result = await buildMatchPreview({
    fixtureId: 456,
    competition: { leagueId: 39 },
    homeTeam: "Team A",
    awayTeam: "Team B",
    providers: {
      getLineups: async () => ({ data: [] }),
      getInjuries: async () => ({ data: [] }),
      searchLineupNews: async (competition, home, away) => {
        portalCalled = competition.leagueId === 39 && home === "Team A" && away === "Team B";
        return {
          source: "Portales gratuitos",
          items: [{ title: "Posible equipo", url: "https://medio.example/nota" }],
          error: null
        };
      }
    }
  });

  assert.equal(portalCalled, true);
  assert.equal(result.lineup.status, "not_confirmed_by_api");
  assert.equal(result.injuries.status, "not_reported_by_api");
  assert.equal(result.portalArticles[0].title, "Posible equipo");
  assert.match(result.warning, /No confirman por sí solos/);
});

test("keeps API errors visible and does not fabricate lineup data", async () => {
  const result = await buildMatchPreview({
    fixtureId: 789,
    competition: { leagueId: 39 },
    homeTeam: "Team A",
    awayTeam: "Team B",
    providers: {
      getLineups: async () => { throw new Error("API unavailable"); },
      getInjuries: async () => ({ data: [] }),
      searchLineupNews: async () => ({ items: [], source: "Portales", error: null })
    }
  });

  assert.equal(result.lineup.status, "not_confirmed_by_api");
  assert.equal(result.lineup.apiError, "API unavailable");
  assert.deepEqual(result.lineup.data, []);
});

test("sends portal articles to the AI analyzer and preserves its output", async () => {
  let received = [];
  const result = await buildMatchPreview({
    fixtureId: 321,
    competition: { leagueId: 39 },
    homeTeam: "Team A",
    awayTeam: "Team B",
    providers: {
      getLineups: async () => ({ data: [] }),
      getInjuries: async () => ({ data: [] }),
      searchLineupNews: async () => ({
        source: "Portales",
        items: [{ title: "Posible equipo", url: "https://www.espn.com/noticia" }]
      }),
      analyzeNewsArticles: async articles => {
        received = articles;
        return [{ analysisStatus: "analyzed", claims: [{ player: "Jugador A", claimType: "starter" }] }];
      }
    }
  });

  assert.equal(received.length, 1);
  assert.equal(result.analyzedPortalArticles[0].claims[0].player, "Jugador A");
  assert.equal(result.aiAnalysisStatus, "completed");
});
