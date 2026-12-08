const BASE = "https://news.google.com/rss/search";

const SOURCES = {
  128: {
    label: "Portales argentinos (TyC Sports y Olé)",
    domains: "site:tycsports.com OR site:ole.com.ar"
  },
  39: {
    label: "Portales Premier League (BBC Sport, ESPN y Sky Sports)",
    domains: "site:bbc.com/sport OR site:espn.com OR site:skysports.com"
  },
  140: {
    label: "Portales LaLiga (AS, Marca y ESPN)",
    domains: "site:as.com OR site:marca.com OR site:espn.com"
  },
  2: {
    label: "Portales UEFA Champions League (UEFA, BBC Sport y ESPN)",
    domains: "site:uefa.com OR site:bbc.com/sport OR site:espn.com"
  }
};

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function tag(item, name) {
  const match = item.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + name + ">", "i"));
  return match ? decodeXml(match[1]) : "";
}

function parseRss(xml, limit) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
    .slice(0, limit)
    .map(match => {
      const item = match[1];
      return {
        title: tag(item, "title"),
        url: tag(item, "link"),
        publishedAt: tag(item, "pubDate"),
        source: tag(item, "source")
      };
    })
    .filter(item => item.title && item.url);
}

async function searchQuery(query, sourceLabel, { limit = 5 } = {}) {
  const url = new URL(BASE);
  url.searchParams.set("q", query);
  url.searchParams.set("hl", "es-419");
  url.searchParams.set("gl", "AR");
  url.searchParams.set("ceid", "AR:es-419");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Bet-info/0.1 (free football information prototype)" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("RSS respondió HTTP " + response.status);
    const items = parseRss(await response.text(), limit);
    return { source: sourceLabel + " vía Google News RSS", items, error: null };
  } catch (error) {
    return { source: sourceLabel, items: [], error: error.message };
  }
}

async function searchFreePortals(competition, { limit = 5 } = {}) {
  const source = SOURCES[competition.leagueId];
  if (!source) return { source: "Portales gratuitos", items: [], error: "No hay búsqueda configurada para esta competición." };
  const terms = competition.leagueId === 128
    ? '"Liga Profesional" OR "fútbol argentino"'
    : competition.leagueId === 140 ? "LaLiga OR Liga española"
    : competition.leagueId === 2 ? '"Champions League"' : '"Premier League"';
  const query = "(" + terms + ") (fixture OR fecha OR partidos OR bajas OR lesionados OR formación OR lineup OR injury) (" + source.domains + ")";
  return searchQuery(query, source.label, { limit });
}

async function searchLineupNews(competition, homeTeam, awayTeam, { limit = 8 } = {}) {
  const source = SOURCES[competition.leagueId];
  if (!source) return { source: "Portales gratuitos", items: [], error: "No hay búsqueda configurada para esta competición." };
  if (!homeTeam || !awayTeam) {
    return { source: source.label, items: [], error: "Se necesitan los dos equipos para buscar información del partido." };
  }

  const teams = '"' + homeTeam + '" "' + awayTeam + '"';
  const lineupTerms = '(noticias OR previa OR declaraciones OR convocatoria OR titulares OR "team news" OR "match preview" OR lesionados OR bajas OR injury OR alineación OR alineaciones)';
  const researchQueries = [
    { category: "recent_form", query: '"' + homeTeam + '" (últimos partidos OR resultados OR forma reciente OR racha OR rendimiento)' },
    { category: "recent_form", query: '"' + awayTeam + '" (últimos partidos OR resultados OR forma reciente OR racha OR rendimiento)' },
    { category: "standings", query: '(' + teams + ') (tabla OR posiciones OR clasificación OR puntos OR liga)' },
    { category: "head_to_head", query: teams + ' (historial OR enfrentamientos OR antecedentes OR estadísticas OR previa)' }
  ];
  const requests = await Promise.all([
    searchQuery(teams + " " + lineupTerms + " (" + source.domains + ")", source.label, { limit }),
    ...researchQueries.map(item => searchQuery(item.query + " (" + source.domains + ")", source.label, { limit: 4 }).then(result => ({ ...result, category: item.category })))
  ]);
  const seen = new Set();
  const items = requests.flatMap((result, index) => result.items.map(item => ({ ...item, researchCategory: index === 0 ? "team_news" : result.category })))
    .filter(item => { if (seen.has(item.url)) return false; seen.add(item.url); return true; })
    .slice(0, Math.max(limit, 12));
  return {
    source: source.label + " vía Google News RSS",
    items,
    error: requests.every(result => result.error) ? requests.map(result => result.error).join(" | ") : null,
    match: { home: homeTeam, away: awayTeam },
    note: "Se buscan también forma reciente, tabla e historial directo. Los resultados son pistas periodísticas y deben contrastarse; no se toman como estadísticas confirmadas por sí solos."
  };
}

module.exports = { searchFreePortals, searchLineupNews, parseRss };
