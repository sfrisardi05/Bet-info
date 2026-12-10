const fs = require("node:fs");
const path = require("node:path");
const { kickoffDate } = require("./timeWindow");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function isPendingToday(match, date, now) {
  if (String(match.date || "").slice(0, 10) !== date) return false;
  const state = String(match.status || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
  const liveOrUnavailable = /(en juego|entretiempo|primer tiempo|segundo tiempo|tiempo extra|penales|suspendid|cancelad|abandonad|jugando)/.test(state);
  const when = kickoffDate({
    date: match.date,
    kickoff: match.time
  });
  // El horario futuro manda: Promiedos a veces conserva "Finalizado" en el
  // estado aunque el kickoff convertido todavía esté por delante de ahora.
  return Boolean(match.url && match.home && match.away && !liveOrUnavailable && when &&
    when.getTime() > now.getTime());
}

async function main() {
  const date = process.env.MATCH_DATE || buenosAiresDate();
  const maxMatches = Math.max(1, Math.min(Number(process.env.MAX_MATCHES || 40), 40));
  const fixturePath = path.join("public", "fixtures.json");
  if (!fs.existsSync(fixturePath)) {
    throw new Error("No existe public/fixtures.json: primero debe generarse la agenda oficial de Promiedos.");
  }

  const payload = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  if (payload.date !== date || !Array.isArray(payload.matches)) {
    throw new Error("La agenda de Promiedos no corresponde a hoy o no contiene una lista válida.");
  }

  const now = new Date();
  const pending = payload.matches.filter(match => isPendingToday(match, date, now));
  const selected = pending.slice(0, maxMatches).map(match => ({
    fixtureId: match.url,
    competition: { name: match.league || "Partido" },
    homeTeam: match.home,
    awayTeam: match.away,
    date: date + "T00:00:00-03:00",
    kickoff: match.time,
    url: match.url,
    source: "Promiedos"
  }));

  console.log(`Bet-info | Formaciones para los partidos pendientes de Promiedos | ${date} (hora Argentina)`);
  console.log(`Partidos pendientes en fixtures.json: ${pending.length}; se procesan ${selected.length}.`);

  const publishedMatches = [];
  const { buildMatchPreview } = require("./matchPreview");
  for (const fixture of selected) {
    console.log(`\\n${fixture.competition.name} | ${fixture.homeTeam} vs ${fixture.awayTeam} | ${fixture.date.slice(0, 10)} ${fixture.kickoff}`);
    try {
      const preview = await buildMatchPreview(fixture);
      publishedMatches.push({
        fixtureId: fixture.fixtureId, competition: fixture.competition.name,
        home: fixture.homeTeam, away: fixture.awayTeam, date: fixture.date,
        kickoff: fixture.kickoff, sourceUrl: fixture.url,
        lineup: preview.lineup, injuries: preview.injuries, analysis: preview.analysis,
        sources: preview.sources
      });
      console.log(`Alineación: ${preview.lineup.status}; bajas: ${preview.injuries.status}; análisis: ${preview.analysis.status}`);
      if (preview.lineup.sourceUrl) console.log(`Formación tomada de: ${preview.lineup.source || "Portal"} | ${preview.lineup.sourceUrl}`);
      if (preview.lineup.raw) console.log(`Texto local: ${preview.lineup.raw.home}` + `\\nTexto visitante: ${preview.lineup.raw.away}`);
      for (const source of preview.sources.slice(1)) console.log(`Portal consultado: ${source.name} | ${source.title || ""} | ${source.url || ""}`);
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
    windowMinutes: "todos los partidos pendientes de Promiedos",
    sourceStatus: { fixtures: payload.error ? "partial" : "available", fixtureError: payload.error || null },
    matches: publishedMatches
  }, null, 2));
  console.log(`Datos de formaciones publicados: ${publishedMatches.length} partidos pendientes.`);
}

main().catch(error => {
  console.error("Error inesperado:", error.message);
  process.exitCode = 1;
});
