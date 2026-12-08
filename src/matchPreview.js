const apiFootball = require("./providers/apiFootball");
const { searchLineupNews } = require("./providers/freeNews");
const { analyzeNewsArticles } = require("./ai/analyzeArticles");
const { buildMatchAnalysis } = require("./analysis/matchAnalysis");

async function buildMatchPreview({
  fixtureId,
  competition,
  homeTeam,
  awayTeam,
  homeTeamId,
  awayTeamId,
  leagueId,
  season,
  providers = {}
}) {
  const getLineups = providers.getLineups || apiFootball.getLineups;
  const getInjuries = providers.getInjuries || apiFootball.getInjuries;
  const getRecentFixtures = providers.getRecentFixtures || apiFootball.getRecentFixtures;
  const searchNews = providers.searchLineupNews || searchLineupNews;
  const analyzeArticles = providers.analyzeNewsArticles || analyzeNewsArticles;

  const recentAvailable = Boolean(homeTeamId && awayTeamId && leagueId && season);
  const [lineupResult, injuryResult, homeRecentResult, awayRecentResult] = await Promise.allSettled([
    getLineups({ fixture: fixtureId }),
    getInjuries({ fixture: fixtureId }),
    recentAvailable ? getRecentFixtures({ team: homeTeamId, league: leagueId, season, last: 5 }) : Promise.resolve({ data: [] }),
    recentAvailable ? getRecentFixtures({ team: awayTeamId, league: leagueId, season, last: 5 }) : Promise.resolve({ data: [] })
  ]);

  const lineups = lineupResult.status === "fulfilled" ? lineupResult.value.data : [];
  const injuries = injuryResult.status === "fulfilled" ? injuryResult.value.data : [];
  const missingLineup = !lineups || lineups.length === 0;
  const missingInjuries = !injuries || injuries.length === 0;
  const homeRecent = homeRecentResult.status === "fulfilled" ? homeRecentResult.value.data : [];
  const awayRecent = awayRecentResult.status === "fulfilled" ? awayRecentResult.value.data : [];
  const analysis = recentAvailable
    ? buildMatchAnalysis(homeRecent, awayRecent, homeTeamId, awayTeamId)
    : { status: "unavailable", note: "No se recibieron los identificadores de ambos equipos para consultar su forma reciente." };
  if (homeRecentResult.status === "rejected") analysis.homeError = homeRecentResult.reason.message;
  if (awayRecentResult.status === "rejected") analysis.awayError = awayRecentResult.reason.message;

  // Las noticias se buscan siempre: no dependen de que falten datos de la API.
  const portalNews = await searchNews(competition, homeTeam, awayTeam, { limit: 8 });

  const aiArticles = portalNews.items?.length
    ? await analyzeArticles(portalNews.items, { limit: 4 })
    : [];

  return {
    match: { fixtureId, homeTeam, awayTeam },
    analysis,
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
