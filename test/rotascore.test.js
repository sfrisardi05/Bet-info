const test = require("node:test");
const assert = require("node:assert/strict");
const { getDailyFixtures, plain, competitionFor } = require("../src/providers/rotascore");

test("maps supported football competitions from portal headings", () => {
 assert.equal(competitionFor("Champions League").leagueId, 2);
 assert.equal(competitionFor("Premier League").leagueId, 39);
 assert.equal(competitionFor("La Liga").leagueId, 140);
 assert.equal(competitionFor("Liga Profesional Argentina").leagueId, 128);
 assert.equal(competitionFor("Friendly").leagueId, undefined);
});

test("discovers only scheduled supported matches from a portal fixture page", async () => {
 const html = '<h2>Champions League</h2><a href="/en/match/arsenal-real/abc">Arsenal 20:00 Real Madrid</a>' +
  '<h2>Friendly</h2><a href="/en/match/a-b/def">Team A 18:00 Team B</a>' +
  '<h2>Premier League</h2><a href="/en/match/liverpool-chelsea/ghi">Liverpool 19:45 Chelsea</a>' +
  '<h2>La Liga</h2><a href="/en/match/finished-game/jkl">Vallecano 2-1 Ath Bilbao</a>';
 const result = await getDailyFixtures({date:"2026-12-09",fetchImpl:async()=>({ok:true,text:async()=>html})});
 assert.equal(result.data.length,2);
 assert.equal(result.data[0].homeTeam,"Arsenal");
 assert.equal(result.data[0].awayTeam,"Real Madrid");
 assert.equal(result.data[0].competition.leagueId,2);
 assert.equal(result.data[1].competition.leagueId,39);
});

test("converts portal HTML into readable match text", () => {
 assert.match(plain("<h2>Team A</h2><p>Good form &amp; strong attack.</p>"),/Team A/);
 assert.match(plain("<h2>Team A</h2><p>Good form &amp; strong attack.</p>"),/Good form & strong attack/);
});
