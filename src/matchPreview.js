const { getMatchPage, plain } = require("./providers/promiedos");
const { searchLineupNews } = require("./providers/webSearch");
const { getMatchData } = require("./providers/espn");

function extractPreview(text, home, away) {
  const heading = (home + " vs " + away + " preview").toLowerCase();
  const lower = text.toLowerCase();
  const start = lower.indexOf(heading);
  if (start < 0) return "";
  const from = start + heading.length;
  const endCandidates = ["match information", "referee", "missing players", "team matches"]
    .map(term => lower.indexOf(term, from)).filter(index => index > from);
  const end = endCandidates.length ? Math.min(...endCandidates) : Math.min(text.length, from + 2200);
  return text.slice(from, end).split("\n").map(line => line.trim()).filter(Boolean)
    .filter(line => !/^(show more|who wins\?|share|add favorite)$/i.test(line)).join(" ");
}
function extractSpanishAnalysis(text, home, away) {
  const facts = [], stats = {};
  const lower = text.toLowerCase();
  for (const team of [home, away]) {
    const unbeatenAt = lower.indexOf(team.toLowerCase() + " are unbeaten") >= 0 ? lower.indexOf(team.toLowerCase() + " are unbeaten") : lower.indexOf(team.toLowerCase() + " arrive unbeaten");
    const formAt = lower.indexOf(team.toLowerCase() + " have won");
    const at = unbeatenAt >= 0 ? unbeatenAt : formAt;
    if (at < 0) continue;
    const fragment = text.slice(at, at + 240);
    const unbeaten = fragment.match(/(?:are|is|arrive) unbeaten in their last (\d+) matches/i);
    const form = fragment.match(/have won (\d+), drawn (\d+), and lost (\d+) of their last (\d+)/i);
    if (unbeaten) {
      stats[team] = stats[team] || {};
      stats[team].unbeaten = Number(unbeaten[1]);
      facts.push(team + " llega invicto en sus últimos " + unbeaten[1] + " partidos.");
    } else if (form) {
      stats[team] = stats[team] || {};
      stats[team].wins = Number(form[1]); stats[team].draws = Number(form[2]);
      stats[team].losses = Number(form[3]); stats[team].matches = Number(form[4]);
      stats[team].points = stats[team].wins * 3 + stats[team].draws;
      facts.push(team + " consiguió " + form[1] + " victorias, " + form[2] + " empates y " + form[3] + " derrotas en sus últimos " + form[4] + " partidos.");
    }
  }
  const goals = text.match(/Over their last (\d+) matches, (.+?) have averaged ([\d.]+) goals scored and ([\d.]+) conceded per game; (.+?) have averaged ([\d.]+) and ([\d.]+)/i);
  if (goals && goals[2].toLowerCase().includes(home.toLowerCase()) && goals[5].toLowerCase().includes(away.toLowerCase())) {
    stats[home] = { ...(stats[home] || {}), goalsFor: parseFloat(goals[3]), goalsAgainst: parseFloat(goals[4]) };
    stats[away] = { ...(stats[away] || {}), goalsFor: parseFloat(goals[6]), goalsAgainst: parseFloat(goals[7]) };
    facts.push("En los últimos " + goals[1] + " partidos, " + home + " promedió " + goals[3] + " goles a favor y " + goals[4] + " en contra; " + away + " promedió " + goals[6] + " a favor y " + goals[7] + " en contra.");
  }
  const h2h = text.match(/last (\d+) meetings between the sides averaged ([\d.]+) goals per game/i);
  if (h2h) facts.push("Los últimos " + h2h[1] + " enfrentamientos registraron un promedio de " + h2h[2] + " goles por partido.");
  const table = text.match(/(.+?) are (\d+)(?:st|nd|rd|th) in the table with (\d+) points from (\d+) games, while (.+?) sit (\d+)(?:st|nd|rd|th) on (\d+) points from (\d+) games/i);
  if (table && table[1].toLowerCase().includes(home.toLowerCase()) && table[5].toLowerCase().includes(away.toLowerCase())) {
    facts.push("En la tabla, " + home + " está " + table[2] + "º con " + table[3] + " puntos en " + table[4] + " partidos; " + away + " ocupa el " + table[6] + "º lugar con " + table[7] + " puntos en " + table[8] + " encuentros.");
  }
  if (!facts.length) return null;
  const h = stats[home] || {}, a = stats[away] || {};
  let scenario = "";
  if (Number.isFinite(h.goalsFor) && Number.isFinite(a.goalsAgainst) && Number.isFinite(a.goalsFor) && Number.isFinite(h.goalsAgainst)) {
    const homeEdge = h.goalsFor - a.goalsAgainst;
    const awayEdge = a.goalsFor - h.goalsAgainst;
    if (homeEdge > awayEdge + 0.25) scenario = "El cruce de ataque y defensa favorece al local: viene convirtiendo a un ritmo superior al que concede el visitante. ";
    else if (awayEdge > homeEdge + 0.25) scenario = "El cruce de ataque y defensa favorece al visitante: su producción ofensiva supera mejor el nivel de goles que concede el local. ";
    else scenario = "Los promedios de ataque y defensa son parejos; no aparece una ventaja clara en ese aspecto. ";
  }
  if (Number.isFinite(h.points) && Number.isFinite(a.points)) {
    if (h.points > a.points) scenario += "La forma reciente también favorece al local por puntos obtenidos; si sostiene ese ritmo, puede llevar la iniciativa. ";
    else if (a.points > h.points) scenario += "La forma reciente favorece al visitante por puntos obtenidos; puede competir con confianza si mantiene esa eficacia. ";
    else scenario += "La forma reciente está equilibrada, por lo que el desarrollo puede ser cambiante. ";
  }
  if (!scenario) scenario = "Los datos recientes aportan contexto, pero no marcan una ventaja contundente. La eficacia en las áreas y las alineaciones definitivas pueden inclinar el partido. ";
  else scenario += "La lectura es orientativa: las alineaciones definitivas y las bajas confirmadas pueden modificar el escenario.";
  return { scenario: scenario.trim(), factors: facts, confidence: facts.length >= 3 ? "media" : "baja" };
}
function extractInlineTeamXI(text, team) {
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const teamKey = normalize(team);
  const parseNames = value => [...new Set(value.split(/[;,]/).map(name => name.trim()).filter(name => name.length > 2 && name.length < 45))].slice(0, 11);
  const escapedTeam = team.replace(/[.*+?^${}()|[\]\\]/g, "\\  const inline = lines.find(line => {
    const lower = line.toLowerCase();
    return lower.startsWith(team.toLowerCase() + ' starting xi:') || lower.startsWith(team.toLowerCase() + ' xi:');
  });
  if (inline) return parseNames(inline.slice(inline.indexOf(':') + 1));");
  const inline = lines.find(line => {
    const lower = line.toLowerCase();
    return lower.startsWith(team.toLowerCase() + ' starting xi:') ||
      lower.startsWith(team.toLowerCase() + ' xi:') ||
      new RegExp('^' + escapedTeam + '(?:\\s*\\([^)]*\\))?\\s*:\\s*.+
  const headingAt = lines.findIndex(line => {
    const key = normalize(line);
    return key === teamKey || key === teamKey + ' starting xi' || key === teamKey + ' starting lineup' || key === teamKey + ' starting line up';
  });
  if (headingAt < 0) return null;
  for (let i = headingAt + 1; i <= Math.min(headingAt + 4, lines.length - 1); i++) {
    const match = lines[i].match(/^(?:starting\s+xi|starting\s+line[ -]?up|line[ -]?up|titulares)\s*:\s*(.+)$/i);
    if (match) return parseNames(match[1]);
  }
  return null;
}
function extractLineups(text, home, away) {
  // Handle common portal formats such as 'Arsenal Starting XI: Raya, Timber, ...'.
  const inlineHome = extractInlineTeamXI(text, home);
  const inlineAway = extractInlineTeamXI(text, away);
  if (inlineHome?.length || inlineAway?.length) {
    const confirmed = /confirmed (?:team news|line[ -]?ups?)|alineaci[oó]n(?:es)? confirmada|once confirmado|formaci[oó]n oficial/i.test(text);
    const probable = /probable|predicted|possible|posible/i.test(text);
    const certainty = confirmed ? 'confirmed' : probable ? 'probable' : 'unconfirmed';
    const status = confirmed ? 'confirmed_from_portal' : probable ? 'probable_from_portal' : 'unconfirmed_from_portal';
    return { status, source: 'Portal deportivo', data: [
      { team: { name: home }, formation: null, startXI: (inlineHome || []).map(name => ({ player: { name }, certainty })), substitutes: [] },
      { team: { name: away }, formation: null, startXI: (inlineAway || []).map(name => ({ player: { name }, certainty })), substitutes: [] }
    ] };
  }
  // Promiedos and other portals may publish partial XIs under Spanish or English headings.
  // Show any team-attributed names found; certainty is explicit and conservative.
  const heading = /(?:formaci[oó]n\s+probable|alineaci[oó]n\s+probable|posible\s+(?:formaci[oó]n|alineaci[oó]n|once)|possible\s+(?:starting\s+)?line[ -]?up|probable\s+(?:line[ -]?up|xi)|formaci[oó]n(?:es)?|alineaci[oó]n(?:es)?|once inicial|titulares|starting\s+(?:line[ -]?up|xi)|official\s+(?:line[ -]?up|xi)|confirmed\s+(?:line[ -]?up|xi)|line[ -]?ups?)/gi;
  const headings = [...text.matchAll(heading)];
  if (!headings.length) return { status: "not_published", data: [] };
  const ignored = /^(?:formaci[oó]n(?:es)?|alineaci[oó]n(?:es)?|once inicial|titulares|line[ -]?ups?|starting\s+(?:line[ -]?up|xi)|probable\s+(?:line[ -]?up|xi)|possible\s+(?:starting\s+)?line[ -]?up|missing players|no missing players|team matches|form|related matches|show more|home|away|suplentes|banco|bench|goalkeepers?|defenders?|midfielders?|forwards?|match information)$/i;
  const extractNames = section => [...new Set(section.split(/\n|\r|\s{2,}|(?<=\))\s+/)
    .map(value => value.replace(/^[-•*\d.)\s]+/, "").replace(/\s*\([^)]*\)\s*$/, "").trim())
    .filter(value => value.length > 2 && value.length < 45 && !ignored.test(value) &&
      !/\b(injured|suspended|matches missed|expected return|goalkeeper|defender|forward|midfielder|substitute|lineup|formation|arquero|defensor|mediocampista|delantero|suplente)\b/i.test(value) &&
      !/^\d{1,2}(?::\d{2})?$/.test(value)))];
  for (let index = 0; index < headings.length; index++) {
    const from = headings[index].index + headings[index][0].length;
    const next = headings[index + 1]?.index ?? text.length;
    const section = text.slice(from, Math.min(next, from + 3000));
    const homeAt = section.toLowerCase().indexOf(home.toLowerCase());
    const awayAt = section.toLowerCase().indexOf(away.toLowerCase());
    if (homeAt < 0 || awayAt < 0 || homeAt === awayAt) continue;
    const homeFirst = homeAt < awayAt;
    const firstAt = homeFirst ? homeAt + home.length : awayAt + away.length;
    const secondAt = homeFirst ? awayAt : homeAt;
    const firstNames = extractNames(section.slice(firstAt, secondAt)).slice(0, 11);
    const secondStart = secondAt + (homeFirst ? away.length : home.length);
    const secondNames = extractNames(section.slice(secondStart)).slice(0, 11);
    // At least one identified player per team is enough to show a partial lineup.
    if (!firstNames.length && !secondNames.length) continue;
    const previousHeading = headings[index - 1];
    const previousLabel = previousHeading &&
      headings[index].index - (previousHeading.index + previousHeading[0].length) < 80 &&
      /probable|possible|posible/i.test(previousHeading[0]) ? previousHeading[0] : "";
    const headingAndSection = previousLabel + " " + headings[index][0] + " " + section;
    const sectionConfirmed = /confirmed line[ -]?up|official line[ -]?up|line[ -]?up confirmed|alineaci[oó]n confirmada|once confirmado|formaci[oó]n oficial|titulares confirmados/i.test(headingAndSection);
    const sectionPossible = /possible\s+(?:starting\s+)?line[ -]?up|possible xi|posible\s+(?:formaci[oó]n|alineaci[oó]n|once)/i.test(headingAndSection);
    const sectionProbable = /probable\s+(?:line[ -]?up|xi)|formaci[oó]n probable|alineaci[oó]n probable|once probable/i.test(headingAndSection);
    const certainty = sectionConfirmed ? "confirmed" : sectionPossible ? "possible" : sectionProbable ? "probable" : "unconfirmed";
    const byTeam = homeFirst
      ? [{ team: home, names: firstNames }, { team: away, names: secondNames }]
      : [{ team: away, names: firstNames }, { team: home, names: secondNames }];
    const data = [home, away].map(team => {
      const group = byTeam.find(item => item.team === team);
      return { team: { name: team }, formation: null,
        startXI: group.names.map(name => ({ player: { name }, certainty })), substitutes: [] };
    });
    const status = certainty === "confirmed" ? "confirmed_from_portal"
      : certainty === "probable" ? "probable_from_portal"
      : certainty === "possible" ? "possible_from_portal" : "unconfirmed_from_portal";
    return { status, source: "Promiedos", data };
  }
  return { status: "not_published", data: [] };
}
function extractEspnLineups(summary, home, away, eventState = "pre") {
  const rosters = Array.isArray(summary?.rosters) ? summary.rosters : [];
  if (rosters.length < 2) return { status: "not_published", data: [] };
  const teams = [home, away];
  const data = teams.map((teamName, index) => {
    const rosterBlock = rosters[index] || {};
    const roster = Array.isArray(rosterBlock.roster) ? rosterBlock.roster : [];
    const starters = roster.filter(player => player?.starter === true && player?.athlete?.displayName)
      .map(player => ({ player: { name: player.athlete.displayName }, certainty: eventState === "in" || eventState === "post" ? "confirmed" : "probable" }));
    const apiTeamName = summary?.boxscore?.form?.[index]?.team?.displayName ||
      rosterBlock?.team?.displayName || teamName;
    return { team: { name: apiTeamName }, formation: rosterBlock.formation || null, startXI: starters, substitutes: [] };
  });
  if (data.some(team => team.startXI.length !== 11)) return { status: "not_published", data: [] };
  const confirmed = eventState === "in" || eventState === "post";
  return { status: confirmed ? "confirmed_from_portal" : "probable_from_portal", source: "ESPN", data };
}
function extractAbsences(text) {
  const start = text.toLowerCase().indexOf("missing players");
  if (start < 0) return [];
  const tail = text.slice(start + "missing players".length);
  const end = ["starting lineup", "team matches", "form"].map(term => tail.toLowerCase().indexOf(term)).filter(index => index >= 0);
  const section = end.length ? tail.slice(0, Math.min(...end)) : tail.slice(0, 700);
  if (/no missing players/i.test(section)) return [];
  const items = [];
  for (const line of section.split("\n").map(x => x.trim()).filter(Boolean)) {
    const match = line.match(/^(.+?)(?:\s+\d+\s+matches missed)?\s+(Injured|Suspended|Doubtful|Unavailable|In doubt)\s*:?\s*(.*)$/i);
    if (!match) continue;
    items.push({ team: { name: "Equipo por confirmar" }, player: { name: match[1].trim(), reason: match[2] + (match[3] ? ": " + match[3] : "") }, certainty: "reported_by_portal", source: "Portal deportivo" });
  }
  return items;
}
async function extractArticleLineups(articles, home, away, fetchImpl = fetch) {
  const candidates = articles.filter(item => /formaci[oó]n|alineaci[oó]n|titulares|once inicial|starting xi|starting lineup|line[ -]?up|team news|probable xi/i.test((item.title || '') + ' ' + (item.rssDescription || ''))).slice(0, 4);
  for (const article of candidates) {
    let articleText = plain(article.rssDescription || '');
    try {
      const parsed = new URL(article.url);
      if (!/^https?:$/.test(parsed.protocol)) continue;
      const response = await fetchImpl(parsed, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BetInfo/1.0)', 'Accept': 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const html = (await response.text()).slice(0, 1500000);
        const pageText = plain(html);
        if (pageText.length > articleText.length) articleText = pageText;
      }
    } catch { /* Search-result summary can still contain a usable partial XI. */ }
    const found = extractLineups(articleText, home, away);
    if (found.status !== 'not_published') return { ...found, source: article.source || article.domain || 'Portal deportivo', sourceUrl: article.url };
  }
  return { status: 'not_published', data: [] };
}
function extractNewsEvidence(articles = []) {
  return articles.slice(0, 8).map(item => ({
    name: item.source || "Portal deportivo", url: item.url, title: item.title,
    publishedAt: item.publishedAt || null, domain: item.domain || null, engine: item.engine || null, summary: plain(item.rssDescription || "").slice(0, 300)
  }));
}
async function buildMatchPreview({ date, competition, homeTeam, awayTeam, url, fixtureId, providers = {} }) {
  const getPage = providers.getMatchPage || getMatchPage;
  const searchNews = providers.searchLineupNews || searchLineupNews;
  const getEspn = providers.getMatchData || getMatchData;
  let page = { url: url || fixtureId, text: "" };
  try { page = await getPage(url || fixtureId); } catch { /* Match facts can still be retrieved from other free portals. */ }
  const text = page.text || plain(page.html || "");
  const portalPreview = extractPreview(text, homeTeam, awayTeam);
  const spanishAnalysis = extractSpanishAnalysis(portalPreview, homeTeam, awayTeam);
  let lineup = extractLineups(text, homeTeam, awayTeam);
  const absences = extractAbsences(text);
  let articles = [];
  try {
    const result = await searchNews(competition, homeTeam, awayTeam, { limit: 8 });
    articles = result.items || [];
  } catch { /* Search results are supporting evidence only. */ }
  if (lineup.status === "not_published") {
    const articleLineup = await extractArticleLineups(articles, homeTeam, awayTeam, providers.fetchArticle || fetch);
    if (articleLineup.status !== "not_published") lineup = articleLineup;
  }
  let espn = null, espnError = null;
  if (date) {
    try {
      espn = await getEspn({ date: String(date).slice(0, 10), competition, homeTeam, awayTeam });
      if (espn?.status === "unavailable" && !/no encontró este partido/i.test(espn.error || "")) {
        const retry = await getEspn({ date: String(date).slice(0, 10), competition, homeTeam, awayTeam });
        if (retry?.status === "available") espn = retry;
      }
      if (espn?.status === "unavailable") espnError = espn.error || "ESPN no entregó datos comparables.";
    } catch (error) { espnError = error.message; }
  }
  if (lineup.status === "not_published" && espn?.status === "available") {
    const espnLineup = extractEspnLineups(espn.summary, homeTeam, awayTeam, espn.eventState || "pre");
    if (espnLineup.status !== "not_published") lineup = espnLineup;
  }
  const analysis = espn?.analysis?.status === "portal_based" || espn?.analysis?.status === "limited"
    ? { ...espn.analysis, sourceCount: 1 + new Set(articles.map(item => item.domain || item.source).filter(Boolean)).size }
    : spanishAnalysis ? {
      status: "portal_based", scenario: spanishAnalysis.scenario,
      factors: spanishAnalysis.factors, confidence: spanishAnalysis.confidence,
      sourceCount: 1 + articles.length
    } : { status: "unavailable", scenario: null, factors: [], confidence: "baja" };
  const injuries = { status: absences.length ? "reported_by_portal" : "unavailable", source: absences.length ? "Portal deportivo" : null, data: absences };
  const sources = [{ name: "Promiedos", url: page.url || url || null }];
  if (espn?.status === "available") sources.push({ name: "ESPN", url: espn.url });
  return { lineup, injuries, analysis, sources: [...sources, ...extractNewsEvidence(articles)], espnError };
}
module.exports = { buildMatchPreview, extractPreview, extractLineups, extractEspnLineups, extractAbsences, extractNewsEvidence, extractArticleLineups, extractSpanishAnalysis };
, 'i').test(line);
  });
  if (inline) return parseNames(inline.slice(inline.indexOf(':') + 1));
  const headingAt = lines.findIndex(line => {
    const key = normalize(line);
    return key === teamKey || key === teamKey + ' starting xi' || key === teamKey + ' starting lineup' || key === teamKey + ' starting line up';
  });
  if (headingAt < 0) return null;
  for (let i = headingAt + 1; i <= Math.min(headingAt + 4, lines.length - 1); i++) {
    const match = lines[i].match(/^(?:starting\s+xi|starting\s+line[ -]?up|line[ -]?up|titulares)\s*:\s*(.+)$/i);
    if (match) return parseNames(match[1]);
  }
  return null;
}
function extractLineups(text, home, away) {
  // Handle common portal formats such as 'Arsenal Starting XI: Raya, Timber, ...'.
  const inlineHome = extractInlineTeamXI(text, home);
  const inlineAway = extractInlineTeamXI(text, away);
  if (inlineHome?.length || inlineAway?.length) {
    const confirmed = /confirmed (?:team news|line[ -]?ups?)|alineaci[oó]n(?:es)? confirmada|once confirmado|formaci[oó]n oficial/i.test(text);
    const probable = /probable|predicted|possible|posible/i.test(text);
    const certainty = confirmed ? 'confirmed' : probable ? 'probable' : 'unconfirmed';
    const status = confirmed ? 'confirmed_from_portal' : probable ? 'probable_from_portal' : 'unconfirmed_from_portal';
    return { status, source: 'Portal deportivo', data: [
      { team: { name: home }, formation: null, startXI: (inlineHome || []).map(name => ({ player: { name }, certainty })), substitutes: [] },
      { team: { name: away }, formation: null, startXI: (inlineAway || []).map(name => ({ player: { name }, certainty })), substitutes: [] }
    ] };
  }
  // Promiedos and other portals may publish partial XIs under Spanish or English headings.
  // Show any team-attributed names found; certainty is explicit and conservative.
  const heading = /(?:formaci[oó]n\s+probable|alineaci[oó]n\s+probable|posible\s+(?:formaci[oó]n|alineaci[oó]n|once)|possible\s+(?:starting\s+)?line[ -]?up|probable\s+(?:line[ -]?up|xi)|formaci[oó]n(?:es)?|alineaci[oó]n(?:es)?|once inicial|titulares|starting\s+(?:line[ -]?up|xi)|official\s+(?:line[ -]?up|xi)|confirmed\s+(?:line[ -]?up|xi)|line[ -]?ups?)/gi;
  const headings = [...text.matchAll(heading)];
  if (!headings.length) return { status: "not_published", data: [] };
  const ignored = /^(?:formaci[oó]n(?:es)?|alineaci[oó]n(?:es)?|once inicial|titulares|line[ -]?ups?|starting\s+(?:line[ -]?up|xi)|probable\s+(?:line[ -]?up|xi)|possible\s+(?:starting\s+)?line[ -]?up|missing players|no missing players|team matches|form|related matches|show more|home|away|suplentes|banco|bench|goalkeepers?|defenders?|midfielders?|forwards?|match information)$/i;
  const extractNames = section => [...new Set(section.split(/\n|\r|\s{2,}|(?<=\))\s+/)
    .map(value => value.replace(/^[-•*\d.)\s]+/, "").replace(/\s*\([^)]*\)\s*$/, "").trim())
    .filter(value => value.length > 2 && value.length < 45 && !ignored.test(value) &&
      !/\b(injured|suspended|matches missed|expected return|goalkeeper|defender|forward|midfielder|substitute|lineup|formation|arquero|defensor|mediocampista|delantero|suplente)\b/i.test(value) &&
      !/^\d{1,2}(?::\d{2})?$/.test(value)))];
  for (let index = 0; index < headings.length; index++) {
    const from = headings[index].index + headings[index][0].length;
    const next = headings[index + 1]?.index ?? text.length;
    const section = text.slice(from, Math.min(next, from + 3000));
    const homeAt = section.toLowerCase().indexOf(home.toLowerCase());
    const awayAt = section.toLowerCase().indexOf(away.toLowerCase());
    if (homeAt < 0 || awayAt < 0 || homeAt === awayAt) continue;
    const homeFirst = homeAt < awayAt;
    const firstAt = homeFirst ? homeAt + home.length : awayAt + away.length;
    const secondAt = homeFirst ? awayAt : homeAt;
    const firstNames = extractNames(section.slice(firstAt, secondAt)).slice(0, 11);
    const secondStart = secondAt + (homeFirst ? away.length : home.length);
    const secondNames = extractNames(section.slice(secondStart)).slice(0, 11);
    // At least one identified player per team is enough to show a partial lineup.
    if (!firstNames.length && !secondNames.length) continue;
    const previousHeading = headings[index - 1];
    const previousLabel = previousHeading &&
      headings[index].index - (previousHeading.index + previousHeading[0].length) < 80 &&
      /probable|possible|posible/i.test(previousHeading[0]) ? previousHeading[0] : "";
    const headingAndSection = previousLabel + " " + headings[index][0] + " " + section;
    const sectionConfirmed = /confirmed line[ -]?up|official line[ -]?up|line[ -]?up confirmed|alineaci[oó]n confirmada|once confirmado|formaci[oó]n oficial|titulares confirmados/i.test(headingAndSection);
    const sectionPossible = /possible\s+(?:starting\s+)?line[ -]?up|possible xi|posible\s+(?:formaci[oó]n|alineaci[oó]n|once)/i.test(headingAndSection);
    const sectionProbable = /probable\s+(?:line[ -]?up|xi)|formaci[oó]n probable|alineaci[oó]n probable|once probable/i.test(headingAndSection);
    const certainty = sectionConfirmed ? "confirmed" : sectionPossible ? "possible" : sectionProbable ? "probable" : "unconfirmed";
    const byTeam = homeFirst
      ? [{ team: home, names: firstNames }, { team: away, names: secondNames }]
      : [{ team: away, names: firstNames }, { team: home, names: secondNames }];
    const data = [home, away].map(team => {
      const group = byTeam.find(item => item.team === team);
      return { team: { name: team }, formation: null,
        startXI: group.names.map(name => ({ player: { name }, certainty })), substitutes: [] };
    });
    const status = certainty === "confirmed" ? "confirmed_from_portal"
      : certainty === "probable" ? "probable_from_portal"
      : certainty === "possible" ? "possible_from_portal" : "unconfirmed_from_portal";
    return { status, source: "Promiedos", data };
  }
  return { status: "not_published", data: [] };
}
function extractEspnLineups(summary, home, away, eventState = "pre") {
  const rosters = Array.isArray(summary?.rosters) ? summary.rosters : [];
  if (rosters.length < 2) return { status: "not_published", data: [] };
  const teams = [home, away];
  const data = teams.map((teamName, index) => {
    const rosterBlock = rosters[index] || {};
    const roster = Array.isArray(rosterBlock.roster) ? rosterBlock.roster : [];
    const starters = roster.filter(player => player?.starter === true && player?.athlete?.displayName)
      .map(player => ({ player: { name: player.athlete.displayName }, certainty: eventState === "in" || eventState === "post" ? "confirmed" : "probable" }));
    const apiTeamName = summary?.boxscore?.form?.[index]?.team?.displayName ||
      rosterBlock?.team?.displayName || teamName;
    return { team: { name: apiTeamName }, formation: rosterBlock.formation || null, startXI: starters, substitutes: [] };
  });
  if (data.some(team => team.startXI.length !== 11)) return { status: "not_published", data: [] };
  const confirmed = eventState === "in" || eventState === "post";
  return { status: confirmed ? "confirmed_from_portal" : "probable_from_portal", source: "ESPN", data };
}
function extractAbsences(text) {
  const start = text.toLowerCase().indexOf("missing players");
  if (start < 0) return [];
  const tail = text.slice(start + "missing players".length);
  const end = ["starting lineup", "team matches", "form"].map(term => tail.toLowerCase().indexOf(term)).filter(index => index >= 0);
  const section = end.length ? tail.slice(0, Math.min(...end)) : tail.slice(0, 700);
  if (/no missing players/i.test(section)) return [];
  const items = [];
  for (const line of section.split("\n").map(x => x.trim()).filter(Boolean)) {
    const match = line.match(/^(.+?)(?:\s+\d+\s+matches missed)?\s+(Injured|Suspended|Doubtful|Unavailable|In doubt)\s*:?\s*(.*)$/i);
    if (!match) continue;
    items.push({ team: { name: "Equipo por confirmar" }, player: { name: match[1].trim(), reason: match[2] + (match[3] ? ": " + match[3] : "") }, certainty: "reported_by_portal", source: "Portal deportivo" });
  }
  return items;
}
async function extractArticleLineups(articles, home, away, fetchImpl = fetch) {
  const candidates = articles.filter(item => /formaci[oó]n|alineaci[oó]n|titulares|once inicial|starting xi|starting lineup|line[ -]?up|team news|probable xi/i.test((item.title || '') + ' ' + (item.rssDescription || ''))).slice(0, 4);
  for (const article of candidates) {
    let articleText = plain(article.rssDescription || '');
    try {
      const parsed = new URL(article.url);
      if (!/^https?:$/.test(parsed.protocol)) continue;
      const response = await fetchImpl(parsed, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BetInfo/1.0)', 'Accept': 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const html = (await response.text()).slice(0, 1500000);
        const pageText = plain(html);
        if (pageText.length > articleText.length) articleText = pageText;
      }
    } catch { /* Search-result summary can still contain a usable partial XI. */ }
    const found = extractLineups(articleText, home, away);
    if (found.status !== 'not_published') return { ...found, source: article.source || article.domain || 'Portal deportivo', sourceUrl: article.url };
  }
  return { status: 'not_published', data: [] };
}
function extractNewsEvidence(articles = []) {
  return articles.slice(0, 8).map(item => ({
    name: item.source || "Portal deportivo", url: item.url, title: item.title,
    publishedAt: item.publishedAt || null, domain: item.domain || null, engine: item.engine || null, summary: plain(item.rssDescription || "").slice(0, 300)
  }));
}
async function buildMatchPreview({ date, competition, homeTeam, awayTeam, url, fixtureId, providers = {} }) {
  const getPage = providers.getMatchPage || getMatchPage;
  const searchNews = providers.searchLineupNews || searchLineupNews;
  const getEspn = providers.getMatchData || getMatchData;
  let page = { url: url || fixtureId, text: "" };
  try { page = await getPage(url || fixtureId); } catch { /* Match facts can still be retrieved from other free portals. */ }
  const text = page.text || plain(page.html || "");
  const portalPreview = extractPreview(text, homeTeam, awayTeam);
  const spanishAnalysis = extractSpanishAnalysis(portalPreview, homeTeam, awayTeam);
  let lineup = extractLineups(text, homeTeam, awayTeam);
  const absences = extractAbsences(text);
  let articles = [];
  try {
    const result = await searchNews(competition, homeTeam, awayTeam, { limit: 8 });
    articles = result.items || [];
  } catch { /* Search results are supporting evidence only. */ }
  if (lineup.status === "not_published") {
    const articleLineup = await extractArticleLineups(articles, homeTeam, awayTeam, providers.fetchArticle || fetch);
    if (articleLineup.status !== "not_published") lineup = articleLineup;
  }
  let espn = null, espnError = null;
  if (date) {
    try {
      espn = await getEspn({ date: String(date).slice(0, 10), competition, homeTeam, awayTeam });
      if (espn?.status === "unavailable" && !/no encontró este partido/i.test(espn.error || "")) {
        const retry = await getEspn({ date: String(date).slice(0, 10), competition, homeTeam, awayTeam });
        if (retry?.status === "available") espn = retry;
      }
      if (espn?.status === "unavailable") espnError = espn.error || "ESPN no entregó datos comparables.";
    } catch (error) { espnError = error.message; }
  }
  if (lineup.status === "not_published" && espn?.status === "available") {
    const espnLineup = extractEspnLineups(espn.summary, homeTeam, awayTeam, espn.eventState || "pre");
    if (espnLineup.status !== "not_published") lineup = espnLineup;
  }
  const analysis = espn?.analysis?.status === "portal_based" || espn?.analysis?.status === "limited"
    ? { ...espn.analysis, sourceCount: 1 + new Set(articles.map(item => item.domain || item.source).filter(Boolean)).size }
    : spanishAnalysis ? {
      status: "portal_based", scenario: spanishAnalysis.scenario,
      factors: spanishAnalysis.factors, confidence: spanishAnalysis.confidence,
      sourceCount: 1 + articles.length
    } : { status: "unavailable", scenario: null, factors: [], confidence: "baja" };
  const injuries = { status: absences.length ? "reported_by_portal" : "unavailable", source: absences.length ? "Portal deportivo" : null, data: absences };
  const sources = [{ name: "Promiedos", url: page.url || url || null }];
  if (espn?.status === "available") sources.push({ name: "ESPN", url: espn.url });
  return { lineup, injuries, analysis, sources: [...sources, ...extractNewsEvidence(articles)], espnError };
}
module.exports = { buildMatchPreview, extractPreview, extractLineups, extractEspnLineups, extractAbsences, extractNewsEvidence, extractArticleLineups, extractSpanishAnalysis };
