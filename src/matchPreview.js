const apiFootball = require("./providers/apiFootball");
const { searchLineupNews } = require("./providers/freeNews");
const { analyzeNewsArticles } = require("./ai/analyzeArticles");

async function buildMatchPreview({
  fixtureId,
  competition,
  homeTeam,
  awayTeam,
  providers = {}
}) {
  const getLineups = providers.getLineups || apiFootball.getLineups;
  const getInjuries = providers.getInjuries || apiFootball.getInjuries;
  const searchNews = providers.searchLineupNews || searchLineupNews;
  const analyzeArticles = providers.analyzeNewsArticles || analyzeNewsArticles;

  const [lineupResult, injuryResult] = await Promise.allSettled([
    getLineups({ fixture: fixtureId }),
    getInjuries({ fixture: fixtureId })
  ]);

  const lineups = lineupResult.status === "fulfilled" ? lineupResult.value.data : [];
  const injuries = injuryResult.status === "fulfilled" ? injuryResult.value.data : [];
  const missingLineup = !lineups || lineups.length === 0;
  const missingInjuries = !injuries || injuries.length === 0;

  let portalNews = { source: null, items: [], error: null, note: null };
  if (missingLineup || missingInjuries) {
    portalNews = await searchNews(competition, homeTeam, awayTeam, { limit: 8 });
  }

  const aiArticles = portalNews.items?.length
    ? await analyzeArticles(portalNews.items, { limit: 4 })
    : [];

  return {
    match: { fixtureId, homeTeam, awayTeam },
    lineup: {
      status: missingLineup ? "not_confirmed_by_api" : "available_from_api",
      source: missingLineup ? null : "API-Football",
      data: lineups || [],
      apiError: lineupResult.status === "rejected" ? lineupResult.reason.message : null
    },
    injuries: {
      status: missingInjuries ? "not_reported_by_api" : "available_from_api",
      source: missingInjuries ? null : "API-Football",
      data: injuries || [],
      apiError: injuryResult.status === "rejected" ? injuryResult.reason.message : null
    },
    portalArticles: portalNews.items || [],
    analyzedPortalArticles: aiArticles,
    aiAnalysisStatus: aiArticles.some(item => item.analysisStatus === "analyzed")
      ? "completed"
      : (process.env.GROQ_API_KEY ? "unavailable" : "not_configured"),
    portalSource: portalNews.source,
    portalError: portalNews.error,
    warning: "Los artículos de portales son pistas para investigar. No confirman por sí solos titulares ni lesiones; cada dato debe verificarse y etiquetarse antes de publicarse."
  };
}

module.exports = { buildMatchPreview };
