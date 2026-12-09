const fs = require("node:fs");
const { getFixtures } = require("./providers/apiFootball");
const { buildMatchPreview } = require("./matchPreview");
const competitions = require("./competitions");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function main() {
  const date = process.env.MATCH_DATE || buenosAiresDate();
  const maxMatches = Math.max(1, Math.min(Number(process.env.MAX_MATCHES || 3), 5));
  console.log(`Bet-info | Previas automáticas | ${date} (hora Argentina)`);

  let fixtures = [];
  let fixtureSourceStatus = "available";
  let fixtureSourceError = null;
  try {
    const result = await getFixtures({ date, timezone: "America/Argentina/Buenos_Aires" });
    fixtures = (result.data || []);
  } catch (error) {
    fixtureSourceStatus = "unavailable";
    fixtureSourceError = error.message;
    console.log(`API-Football no respondió; se continúa sin detener la publicación: ${error.message}`);
  }
  const supported = new Map(competitions.map(item => [item.leagueId, item]));
  fixtures = fixtures
    .filter(item => supported.has(item.league?.id))
    .sort((a, b) => String(a.fixture?.date).localeCompare(String(b.fixture?.date)));

  console.log(`Partidos encontrados en competiciones configuradas: ${fixtures.length}`);
  const publishedMatches = [];
  if (!fixtures.length) {
    console.log(fixtureSourceStatus === "unavailable"
      ? "No se pudieron descubrir partidos hoy. Se publicará igualmente el estado de fuentes."
      : "No hay partidos de las competiciones configuradas para esta fecha. No se generan datos ficticios.");
  }

  const selected = fixtures.slice(0, maxMatches);
  if (fixtures.length > selected.length) {
    console.log(`Se procesarán ${selected.length} de ${fixtures.length} partidos para cuidar la cuota gratuita.`);
  }

  for (const fixture of selected) {
    const competition = supported.get(fixture.league.id);
    const homeTeam = fixture.teams?.home?.name || "Local por definir";
    const awayTeam = fixture.teams?.away?.name || "Visitante por definir";
    const fixtureId = fixture.fixture?.id;
    if (!fixtureId) {
      console.log(`Se omite ${homeTeam} vs ${awayTeam}: API-Football no devolvió ID.`);
      continue;
    }

    console.log("\n" + "=".repeat(68));
    console.log(`${competition.name} | ${homeTeam} vs ${awayTeam}`);
    console.log(`ID ${fixtureId} | ${fixture.fixture?.date || "Horario no disponible"}`);
    try {
      const preview = await buildMatchPreview({
        fixtureId,
        competition,
        homeTeam,
        awayTeam,
        homeTeamId: fixture.teams?.home?.id,
        awayTeamId: fixture.teams?.away?.id,
        leagueId: competition.leagueId,
        season: competition.season
      });
      console.log(`Formación: ${preview.lineup.status}`);
      if (preview.lineup.data.length) console.log(JSON.stringify(preview.lineup.data, null, 2));
      console.log(`Bajas: ${preview.injuries.status}`);
      console.log(`Análisis: ${preview.analysis.status}`);
      if (preview.analysis.status !== "estimated") console.log(`Datos modelo | forma local: ${preview.analysis.homeRecent?.matches ?? 0} | forma visitante: ${preview.analysis.awayRecent?.matches ?? 0} | H2H: ${preview.analysis.headToHead?.matches ?? 0} | tabla local: ${Boolean(preview.analysis.homeStanding)} | tabla visitante: ${Boolean(preview.analysis.awayStanding)} | errores: ${[preview.analysis.homeError, preview.analysis.awayError, preview.analysis.headToHeadError, preview.analysis.standingsError].filter(Boolean).join(" || ") || "sin error informado"}`);
      if (preview.analysis.status === "estimated") console.log(`Probabilidades: ${JSON.stringify(preview.analysis.outcomes)} | Confianza: ${preview.analysis.confidence} | Fuentes: ${(preview.analysis.sources || []).join(", ")}`);
      if (preview.injuries.data.length) console.log(JSON.stringify(preview.injuries.data, null, 2));
      console.log(`Noticias encontradas: ${preview.portalArticles.length}`);
      for (const article of preview.portalArticles) {
        console.log(`- ${article.title} | ${article.source || "Medio no identificado"} | ${article.publishedAt || "Fecha no disponible"}`);
        console.log(`  ${article.url}`);
      }
      console.log(`Análisis IA: ${preview.aiAnalysisStatus}`);
      for (const article of preview.analyzedPortalArticles) {
        console.log(`  Artículo: ${article.title || article.url} [${article.analysisStatus}]`);
        if (article.analysisError) console.log("  Aviso: " + article.analysisError);
        for (const claim of article.claims || []) {
          console.log(`  - ${claim.claimType}: ${claim.summary}`);
          if (claim.evidenceQuote) console.log(`    Evidencia textual: “${claim.evidenceQuote}”`);
          console.log(`    Fuente: ${article.evidenceSource?.url || article.url}`);
        }
      }
      console.log("Criterio: las notas y el análisis de IA son pistas; no equivalen a confirmación oficial.");
      publishedMatches.push({ fixtureId, competition: competition.name, home: homeTeam, away: awayTeam, date: fixture.fixture?.date || null, status: fixture.fixture?.status?.short || null, lineup: preview.lineup, injuries: preview.injuries, analysis: preview.analysis });
    } catch (error) {
      console.log(`No se pudo completar la previa; se conserva el partido y sigue el proceso: ${error.message}`);
      publishedMatches.push({
        fixtureId, competition: competition.name, home: homeTeam, away: awayTeam,
        date: fixture.fixture?.date || null, status: fixture.fixture?.status?.short || null,
        lineup: { status: "unavailable", data: [] },
        injuries: { status: "unavailable", data: [] },
        analysis: { status: "unavailable", note: "No se pudo completar el análisis de este partido. Se publican igualmente los datos básicos del encuentro." }
      });
    }
  }
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/data.json", JSON.stringify({ generatedAt: new Date().toISOString(), date, timezone: "America/Argentina/Buenos_Aires", sourceStatus: { fixtures: fixtureSourceStatus, fixtureError: fixtureSourceError }, matches: publishedMatches }, null, 2));
  console.log(`Datos listos para la web: public/data.json (${publishedMatches.length} previas).`);
}

main().catch(error => {
  console.error("Error inesperado al generar previas:", error.message);
  try {
    fs.mkdirSync("public", { recursive: true });
    fs.writeFileSync("public/data.json", JSON.stringify({ generatedAt: new Date().toISOString(), date: process.env.MATCH_DATE || buenosAiresDate(), timezone: "America/Argentina/Buenos_Aires", sourceStatus: { fixtures: "unexpected_error", fixtureError: error.message }, matches: [] }, null, 2));
    console.log("Se publica una actualización vacía pero válida para que la web no quede bloqueada.");
  } catch (writeError) {
    console.error("No se pudo escribir el archivo de publicación:", writeError.message);
    process.exitCode = 1;
  }
});
