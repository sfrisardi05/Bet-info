const fs = require("node:fs");
const { getDailyFixtures } = require("./providers/rotascore");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function main() {
  const date = process.env.MATCH_DATE || buenosAiresDate();
  const maxMatches = Math.max(1, Math.min(Number(process.env.MAX_MATCHES || 3), 5));
  console.log(`Bet-info | Previas desde portales gratuitos | ${date} (hora Argentina)`);
  let fixtures = [], fixtureSourceStatus = "available", fixtureSourceError = null;
  try {
    const result = await getDailyFixtures({ date });
    fixtures = result.data || [];
  } catch (error) {
    fixtureSourceStatus = "unavailable";
    fixtureSourceError = error.message;
    console.log("No se pudo consultar el calendario de Rotascore: " + error.message);
  }
  fixtures = fixtures.filter(item => item.kickoff && item.url)
    .sort((a, b) => String(a.kickoff).localeCompare(String(b.kickoff)));
  const selected = fixtures.slice(0, maxMatches);
  console.log(`Partidos futuros encontrados en portales: ${fixtures.length}; se procesan ${selected.length}.`);
  const publishedMatches = [];
  for (const fixture of selected) {
    const { buildMatchPreview } = require("./matchPreview");
    console.log(`\n${fixture.competition.name} | ${fixture.homeTeam} vs ${fixture.awayTeam} | ${fixture.kickoff}`);
    try {
      const preview = await buildMatchPreview({ ...fixture });
      publishedMatches.push({
        fixtureId: fixture.fixtureId, competition: fixture.competition.name,
        home: fixture.homeTeam, away: fixture.awayTeam, date: fixture.date,
        kickoff: fixture.kickoff, sourceUrl: fixture.url,
        lineup: preview.lineup, injuries: preview.injuries, analysis: preview.analysis,
        sources: preview.sources
      });
      console.log(`Alineación: ${preview.lineup.status}; bajas: ${preview.injuries.status}; análisis: ${preview.analysis.status}`);
    } catch (error) {
      console.log("No se pudo leer la ficha del partido: " + error.message);
      publishedMatches.push({
        fixtureId: fixture.fixtureId, competition: fixture.competition.name,
        home: fixture.homeTeam, away: fixture.awayTeam, date: fixture.date,
        kickoff: fixture.kickoff, sourceUrl: fixture.url,
        lineup: { status: "unavailable", data: [] },
        injuries: { status: "unavailable", data: [] },
        analysis: { status: "unavailable", scenario: null, factors: [] },
        sources: [{ name: "Rotascore", url: fixture.url }]
      });
    }
  }
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/data.json", JSON.stringify({
    generatedAt: new Date().toISOString(), date, timezone: "America/Argentina/Buenos_Aires",
    sourceStatus: { fixtures: fixtureSourceStatus, fixtureError: fixtureSourceError },
    matches: publishedMatches
  }, null, 2));
  console.log(`Datos publicados: ${publishedMatches.length} partidos.`);
}
main().catch(error => {
  console.error("Error inesperado:", error.message);
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/data.json", JSON.stringify({
    generatedAt: new Date().toISOString(), date: process.env.MATCH_DATE || buenosAiresDate(),
    timezone: "America/Argentina/Buenos_Aires", sourceStatus: { fixtures: "unexpected_error" }, matches: []
  }, null, 2));
});
