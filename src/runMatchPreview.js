const { buildMatchPreview } = require("./matchPreview");
const competitions = require("./competitions");

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error("Falta el dato requerido: " + name);
  return value;
}

async function main() {
  const fixtureId = required("FIXTURE_ID");
  const competitionId = Number(required("COMPETITION_ID"));
  const homeTeam = required("HOME_TEAM");
  const awayTeam = required("AWAY_TEAM");
  const competition = competitions.find(item => item.leagueId === competitionId);
  if (!competition) throw new Error("Competición no configurada: " + competitionId);

  const preview = await buildMatchPreview({
    fixtureId,
    competition,
    homeTeam,
    awayTeam
  });

  console.log("# Bet-info | Previa informativa");
  console.log(`## ${homeTeam} vs ${awayTeam}`);
  console.log(`Competición: ${competition.name}`);
  console.log(`ID de partido: ${fixtureId}`);
  console.log("");
  console.log("## Formación");
  console.log(`Estado: ${preview.lineup.status}`);
  if (preview.lineup.apiError) console.log(`Error API: ${preview.lineup.apiError}`);
  if (preview.lineup.data.length) console.log(JSON.stringify(preview.lineup.data, null, 2));
  console.log("");
  console.log("## Lesiones y bajas");
  console.log(`Estado: ${preview.injuries.status}`);
  if (preview.injuries.apiError) console.log(`Error API: ${preview.injuries.apiError}`);
  if (preview.injuries.data.length) console.log(JSON.stringify(preview.injuries.data, null, 2));
  console.log("");
  console.log("## Noticias de portales gratuitos");
  if (preview.portalError) console.log("Error: " + preview.portalError);
  for (const article of preview.portalArticles) {
    console.log(`- ${article.title} | ${article.source || "Medio no identificado"} | ${article.publishedAt || "Fecha no disponible"}`);
    console.log("  " + article.url);
  }
  if (!preview.portalArticles.length) console.log("No se encontraron artículos candidatos.");
  console.log("");
  console.log("## Lectura con IA (Groq)");
  console.log("Estado: " + preview.aiAnalysisStatus);
  for (const article of preview.analyzedPortalArticles) {
    console.log(`### ${article.title || "Artículo sin título"} — ${article.analysisStatus}`);
    if (article.analysisError) console.log("Aviso: " + article.analysisError);
    for (const claim of article.claims || []) {
      console.log(`- [${claim.claimType}] ${claim.summary}`);
      if (claim.evidenceQuote) console.log(`  Cita: “${claim.evidenceQuote}”`);
      console.log("  Fuente: " + (article.evidenceSource?.url || article.url));
    }
  }
  console.log("");
  console.log("## Advertencia");
  console.log(preview.warning);
  console.log("Los resultados de IA son extracción de artículos, no confirmación independiente de los hechos.");
}

main().catch(error => {
  console.error("No se pudo generar la previa:", error.message);
  process.exitCode = 1;
});
