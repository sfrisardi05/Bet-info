const test = require("node:test");
const assert = require("node:assert/strict");
const { extractFixtures, plain, competitionFromContext } = require("../src/providers/promiedos");

test("detects supported Promiedos competitions", () => {
  assert.equal(competitionFromContext("UEFA Champions League").leagueId, 2);
  assert.equal(competitionFromContext("Premier League").leagueId, 39);
  assert.equal(competitionFromContext("Liga Profesional").leagueId, 128);
  assert.equal(competitionFromContext("Liga Profesional - Reserva").name, "Liga Profesional - Reserva");
  assert.equal(competitionFromContext("Amistoso Internacional"), null);
});

test("extracts only matches belonging to the requested calendar date", () => {
  const html = [
    "<h2>martes</h2><p>08/12</p><h3>UEFA Champions League</h3>",
    '<a href="/game/viking-feyenoord/abc">12:45 Viking VS Feyenoord</a>',
    "<h2>miércoles</h2><p>09/12</p><h3>UEFA Champions League</h3>",
    '<a href="/game/arsenal-real/def">14:00 Arsenal VS Real Madrid</a>',
    "<h3>Premier League</h3>",
    '<a href="/game/liverpool-leeds/ghi">09:00 Liverpool VS Leeds United</a>'
  ].join("");
  const matches = extractFixtures(html, "2026-12-09");
  assert.equal(matches.length, 2);
  assert.equal(matches[0].homeTeam, "Arsenal");
  assert.equal(matches[0].awayTeam, "Real Madrid");
  assert.equal(matches[0].competition.leagueId, 2);
  assert.equal(matches[1].competition.leagueId, 39);
});

test("converts Promiedos HTML entities and blocks into text", () => {
  assert.match(plain("<h3>Champions</h3><p>Viking &amp; Feyenoord</p>"), /Viking & Feyenoord/);
});

test("uses only the nearest competition heading and does not inherit an old league", () => {
  const html = [
    "<p>09/12</p><h3>Liga Profesional - Reserva</h3>",
    '<a href="/game/reserves/abc">09:00 Boca Juniors VS River Plate</a>',
    "<h3>FIFA Intercontinental Cup</h3>",
    '<a href="/game/palmeiras-toluca/def">11:00 Palmeiras VS Toluca</a>'
  ].join("");
  const matches = extractFixtures(html, "2026-12-09");
  assert.equal(matches.length, 2);
  assert.equal(matches[0].competition.name, "Liga Profesional - Reserva");
  assert.equal(matches[1].competition.name, "FIFA Intercontinental Cup");
  assert.equal(matches[1].competition.leagueId, null);
});

test("reads the competition from Promiedos calendar label blocks", () => {
  const html = [
    "<p>09/12</p>",
    '<div class="label_block_3__abc label_block__def">FIFA Intercontinental Cup</div>',
    '<a href="/game/palmeiras-toluca/xyz">11:00 Palmeiras VS Toluca</a>'
  ].join("");
  const matches = extractFixtures(html, "2026-12-09");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].competition.name, "FIFA Intercontinental Cup");
  assert.equal(matches[0].competition.leagueId, null);
});
