const fs = require("node:fs");
const { getDailyFixtures } = require("./providers/promiedos");
const { kickoffDate, isWithinUpcomingWindow } = require("./timeWindow");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function addDays(date, days) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
async function main() {
  const requestedDate = process.env.MATCH_DATE;
  const date = requestedDate || buenosAiresDate();
  const dates = requestedDate ? [requestedDate] : [date, addDays(date, 1)];
  const maxMatches = Math.max(1, Math.min(Number(process.env.MAX_MATCHES || 10), 10));
  const windowMinutes = Math.max(1, Math.min(Number(process.env.WINDOW_MINUTES || 1440), 1440));
  console.log(`Bet-info | Partidos que comienzan en los próximos ${windowMinutes} minutos | ${dates.join(", ")} (hora Argentina)`);

  const fixtureResults = [];
  const errors = [];
  for (const targetDate of dates) {
    try {
      const result = await getDailyFixtures({ date: targetDate });
      fixtureResults.push(...(result.data || []));
    } catch (error) {
      errors.push(targetDate + ": " + error.message);
    }
  }
  const now = new Date();
  const seen = new Set();
  const fixtures = fixtureResults.filter(item => {
    if (!item.url || !isWithinUpcomingWindow(item, now, windowMinutes)) return false;
    const key = item.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => kickoffDate(a) - kickoffDate(b));
  const selected = fixtures.slice(0, maxMatches);
  console.log(`Partidos dentro de la ventana: ${fixtures.length}; se procesan ${selected.length}.`);
  if (errors.length) console.log("Avisos de calendario: " + errors.join(" | "));

  const publishedMatches = [];
  for (const fixture of selected) {
    const { buildMatchPreview } = require("./matchPreview");
    const matchDate = String(fixture.date).slice(0, 10);
    console.log(`\\n${fixture.competition.name} | ${fixture.homeTeam} vs ${fixture.awayTeam} | ${matchDate} ${fixture.kickoff}`);
    try {
      const preview = await buildMatchPreview({ ...fixture, date: matchDate });
      publishedMatches.push({
        fixtureId: fixture.fixtureId, competition: fixture.competition.name,
        home: fixture.homeTeam, away: fixture.awayTeam, date: fixture.date,
        kickoff: fixture.kickoff, sourceUrl: fixture.url,
        lineup: preview.lineup, injuries: preview.injuries, analysis: preview.analysis,
        sources: preview.sources
      });
      console.log(`Alineación: ${preview.lineup.status}; bajas: ${preview.injuries.status}; análisis: ${preview.analysis.status}`);
      if (preview.espnError) console.log("Aviso interno de ESPN: " + preview.espnError);
    } catch (error) {
      console.log("No se pudo completar la previa: " + error.message);
      publishedMatches.push({
        fixtureId: fixture.fixtureId, competition: fixture.competition.name,
        home: fixture.homeTeam, away: fixture.awayTeam, date: fixture.date,
        kickoff: fixture.kickoff, sourceUrl: fixture.url,
        lineup: { status: "not_published", data: [] },
        injuries: { status: "unavailable", data: [] },
        analysis: { status: "limited", scenario: "Todavía no hay estadísticas suficientes de fuentes consultadas para comparar este partido.", factors: [] },
        sources: [{ name: "Promiedos", url: fixture.url }]
      });
    }
  }
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/data.json", JSON.stringify({
    generatedAt: new Date().toISOString(), date, timezone: "America/Argentina/Buenos_Aires",
    windowMinutes,
    sourceStatus: { fixtures: errors.length ? "partial" : "available", fixtureError: errors.join(" | ") || null },
    matches: publishedMatches
  }, null, 2));
  console.log(`Datos publicados: ${publishedMatches.length} partidos dentro de los próximos ${windowMinutes} minutos.`);
}
main().catch(error => {
  console.error("Error inesperado:", error.message);
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/data.json", JSON.stringify({
    generatedAt: new Date().toISOString(), date: process.env.MATCH_DATE || buenosAiresDate(),
    timezone: "America/Argentina/Buenos_Aires", windowMinutes: 60,
    sourceStatus: { fixtures: "unexpected_error" }, matches: []
  }, null, 2));
});
