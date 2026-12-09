const LEAGUES = {
  2: "uefa.champions",
  3: "uefa.europa",
  39: "eng.1",
  140: "esp.1",
  135: "ita.1",
  78: "ger.1",
  61: "fra.1",
  128: "arg.1",
  13: "conmebol.libertadores",
  11: "conmebol.sudamericana",
  71: "bra.1",
  239: "col.1"
};
const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/";

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\bmunchen\b/g, "munich").replace(/[^a-z0-9]+/g, " ").trim();
}
function sameTeam(a, b) {
  const x = normalize(a), y = normalize(b);
  return Boolean(x && y && (x === y || (Math.min(x.length, y.length) > 4 && (x.includes(y) || y.includes(x)))));
}
async function fetchJson(url, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Accept": "application/json, text/plain, */*",
      "Referer": "https://www.espn.com/"
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("ESPN respondió HTTP " + response.status);
  return response.json ? response.json() : JSON.parse(await response.text());
}
function teamNames(event) {
  const competitors = event?.competitions?.[0]?.competitors || [];
  return {
    home: competitors.find(x => x.homeAway === "home")?.team?.displayName || "",
    away: competitors.find(x => x.homeAway === "away")?.team?.displayName || ""
  };
}
function numberStat(stats, name) {
  const stat = (Array.isArray(stats) ? stats : []).find(x => x.name === name);
  return stat && Number.isFinite(Number(stat.value)) ? Number(stat.value) : null;
}
function recentForm(record) {
  const teamId = String(record?.team?.id || "");
  const events = (Array.isArray(record?.events) ? record.events : []).slice(0, 5);
  let wins = 0, draws = 0, losses = 0, goalsFor = 0, goalsAgainst = 0, played = 0;
  const form = [];
  for (const event of events) {
    const homeScore = Number(event.homeTeamScore);
    const awayScore = Number(event.awayTeamScore);
    if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) continue;
    const isHome = String(event.homeTeamId) === teamId;
    const gf = isHome ? homeScore : awayScore;
    const ga = isHome ? awayScore : homeScore;
    goalsFor += gf;
    goalsAgainst += ga;
    played += 1;
    if (gf > ga) { wins += 1; form.push("G"); }
    else if (gf === ga) { draws += 1; form.push("E"); }
    else { losses += 1; form.push("P"); }
  }
  return {
    matches: played, wins, draws, losses, goalsFor: played ? +(goalsFor / played).toFixed(2) : null,
    goalsAgainst: played ? +(goalsAgainst / played).toFixed(2) : null,
    points: wins * 3 + draws, pointsPerGame: played ? +((wins * 3 + draws) / played).toFixed(2) : null,
    form: form.join(" · ")
  };
}
function standingFor(summary, teamName) {
  const groups = summary?.standings?.groups || [];
  const entries = groups.flatMap(group => group.standings?.entries || []);
  const entry = entries.find(item => sameTeam(item.team, teamName));
  if (!entry) return null;
  const stats = entry.stats || [];
  return {
    position: numberStat(stats, "rank"),
    points: numberStat(stats, "points"),
    played: numberStat(stats, "gamesPlayed"),
    goalDifference: numberStat(stats, "pointDifferential"),
    wins: numberStat(stats, "wins"),
    draws: numberStat(stats, "ties"),
    losses: numberStat(stats, "losses")
  };
}
function buildPortalAnalysis(summary, homeTeam, awayTeam) {
  const forms = summary?.lastFiveGames || [];
  const homeRecord = forms.find(item => sameTeam(item.team?.displayName, homeTeam));
  const awayRecord = forms.find(item => sameTeam(item.team?.displayName, awayTeam));
  const home = recentForm(homeRecord), away = recentForm(awayRecord);
  const homeStanding = standingFor(summary, homeRecord?.team?.displayName || homeTeam);
  const awayStanding = standingFor(summary, awayRecord?.team?.displayName || awayTeam);
  const factors = [];
  const describeForm = (name, data) => {
    if (!data.matches) return name + ": sin muestra reciente suficiente.";
    return name + " en sus últimos " + data.matches + " partidos: " + data.wins + " victorias, " +
      data.draws + " empates y " + data.losses + " derrotas; promedio de " + data.goalsFor +
      " goles a favor y " + data.goalsAgainst + " en contra.";
  };
  if (home.matches) factors.push(describeForm(homeTeam, home));
  if (away.matches) factors.push(describeForm(awayTeam, away));
  if (homeStanding) factors.push(homeTeam + " está " + homeStanding.position + "º en la tabla con " +
    homeStanding.points + " puntos en " + homeStanding.played + " partidos.");
  if (awayStanding) factors.push(awayTeam + " está " + awayStanding.position + "º en la tabla con " +
    awayStanding.points + " puntos en " + awayStanding.played + " partidos.");

  if (!home.matches || !away.matches) {
    return {
      status: "limited", scenario: "ESPN no ofrece todavía una muestra reciente completa de los dos equipos. " +
        "No se fuerza una ventaja: el partido puede cambiar según las alineaciones y las bajas confirmadas.",
      factors: factors.length ? factors : ["No hay estadísticas comparables suficientes."],
      confidence: "baja", homeRecent: home, awayRecent: away, homeStanding, awayStanding
    };
  }

  const formDiff = home.pointsPerGame - away.pointsPerGame;
  const goalDiff = (home.goalsFor - home.goalsAgainst) - (away.goalsFor - away.goalsAgainst);
  const tableDiff = homeStanding && awayStanding ? homeStanding.position - awayStanding.position : null;
  let scenario = "";
  if (formDiff > 0.4) scenario = "La forma reciente favorece al local: está sumando más puntos por partido y puede intentar llevar la iniciativa desde el comienzo. ";
  else if (formDiff < -0.4) scenario = "La forma reciente favorece al visitante, que llega con una mejor cosecha de puntos y puede encontrar espacios si el local se adelanta. ";
  else scenario = "La forma reciente está bastante pareja; no aparece una ventaja clara en resultados y el desarrollo puede ser cambiante. ";

  if (goalDiff > 0.7) {
    scenario += "El balance de goles de los últimos encuentros también inclina la comparación hacia el local. ";
    factors.push("El balance entre goles convertidos y recibidos es mejor para el local en la muestra reciente.");
  } else if (goalDiff < -0.7) {
    scenario += "El balance de goles reciente favorece al visitante, que viene mostrando mejores números entre ataque y defensa. ";
    factors.push("El balance entre goles convertidos y recibidos es mejor para el visitante en la muestra reciente.");
  } else {
    scenario += "Los números de goles son similares, así que la eficacia en las áreas puede ser decisiva. ";
    factors.push("La producción y los goles recibidos de ambos equipos son relativamente parejos.");
  }
  if (tableDiff !== null) {
    if (tableDiff < 0) scenario += "La tabla también ubica mejor al local, aunque la posición no garantiza el resultado.";
    else if (tableDiff > 0) scenario += "La tabla ubica mejor al visitante; es un respaldo adicional a su momento, no una garantía.";
    else scenario += "Los dos aparecen en posiciones similares en la tabla.";
  } else {
    scenario += "La tabla no ofrece una comparación completa para los dos equipos.";
  }
  scenario += " La localía puede pesar, pero las formaciones definitivas y las bajas confirmadas pueden cambiar el escenario.";
  return {
    status: "portal_based", scenario, factors,
    confidence: homeStanding && awayStanding ? "media" : "baja-media",
    homeRecent: home, awayRecent: away, homeStanding, awayStanding
  };
}
async function getMatchData({ date, competition, homeTeam, awayTeam, fetchImpl = fetch } = {}) {
  const slug = competition?.slug || LEAGUES[competition?.leagueId];
  if (!slug) return { status: "unavailable", error: "Competición no cubierta por ESPN." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
    return { status: "unavailable", error: "Fecha inválida para consultar ESPN." };
  }
  try {
    const scoreboard = await fetchJson(BASE + slug + "/scoreboard?dates=" + date.replace(/-/g, ""), fetchImpl);
    const event = (scoreboard.events || []).find(item => {
      const names = teamNames(item);
      return sameTeam(names.home, homeTeam) && sameTeam(names.away, awayTeam);
    });
    if (!event) return { status: "unavailable", error: "ESPN no encontró este partido en su calendario." };
    const summary = await fetchJson(BASE + slug + "/summary?event=" + event.id, fetchImpl);
    const analysis = buildPortalAnalysis(summary, homeTeam, awayTeam);
    return {
      status: "available", source: "ESPN", eventId: event.id, eventState: event.status?.type?.state || "pre",
      url: "https://www.espn.com/soccer/match/_/gameId/" + event.id,
      analysis, summary
    };
  } catch (error) {
    return { status: "unavailable", error: error.message };
  }
}
module.exports = { getMatchData, buildPortalAnalysis, recentForm, standingFor, normalize, sameTeam, LEAGUES };
