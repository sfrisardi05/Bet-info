const GOOGLE_RSS = "https://news.google.com/rss/search";
const BING_RSS = "https://www.bing.com/news/search";

function decodeXml(value = "") {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").trim();
}
function readTag(item, name) {
  const match = item.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return match ? decodeXml(match[1]) : "";
}
function readSource(item) {
  const match = item.match(/<(?:[\w.-]+:)?source\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?source>/i);
  if (!match) return { name: "", url: "" };
  const url = (match[1].match(/\burl=["']([^"']+)["']/i) || [])[1] || "";
  return { name: decodeXml(match[2]), url };
}
function hostOf(value) {
  try { return new URL(value).hostname.replace(/^www\./, "").toLowerCase(); }
  catch { return ""; }
}
function articleUrl(value) {
  try {
    const parsed = new URL(value);
    if (parsed.hostname.endsWith("bing.com") && parsed.pathname.includes("apiclick")) {
      const target = parsed.searchParams.get("url");
      if (target) return target;
    }
    return value;
  } catch { return value; }
}
function parseSearchRss(xml, engine, limit = 8) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, limit).map(match => {
    const item = match[1];
    const link = articleUrl(readTag(item, "link"));
    const publisher = readSource(item);
    const domain = hostOf(publisher.url) || hostOf(link);
    return {
      title: readTag(item, "title"),
      url: link,
      source: publisher.name || domain || engine,
      sourceUrl: publisher.url || null,
      domain,
      publishedAt: readTag(item, "pubDate") || readTag(item, "published") || null,
      summary: readTag(item, "description"),
      engine
    };
  }).filter(item => item.title && item.url);
}
function buildQueries(competition, homeTeam, awayTeam) {
  const home = '"' + homeTeam + '"';
  const away = '"' + awayTeam + '"';
  const pair = home + " " + away;
  return [
    { category: "lineups", query: pair + ' (vs OR versus OR "match center" OR "centro de partido") (site:promiedos.com.ar/game OR site:espn.com OR site:365scores.com OR site:sofascore.com OR site:besoccer.com OR site:goal.com OR site:tycsports.com OR site:ole.com.ar OR site:futbolred.com OR site:as.com)' },
    { category: "lineups", query: pair + ' ("formación probable" OR "alineación probable" OR "posible once" OR titulares OR "probable lineup" OR "predicted lineups" OR "starting XI")' },
    { category: "lineups", query: pair + ' ("así formaría" OR "así formarían" OR "alineaciones confirmadas" OR "posible formación" OR "once probable")' },
    { category: "lineups", query: pair + ' (site:espn.com OR site:365scores.com OR site:sofascore.com OR site:besoccer.com OR site:goal.com OR site:tycsports.com OR site:ole.com.ar OR site:futbolred.com OR site:as.com)' },
    { category: "lineups", query: pair + ' ("match center" OR "centro de partido" OR "lineups" OR "alineaciones") (site:flashscore.com OR site:sofascore.com OR site:365scores.com OR site:fotmob.com OR site:livescore.com OR site:onefootball.com OR site:aiscore.com OR site:espn.com OR site:daleverde.com OR site:golmates.com OR site:depor.com)' },
    { category: "lineups", query: pair + ' (site:promiedos.com.ar/game OR site:tycsports.com OR site:ole.com.ar OR site:besoccer.com OR site:goal.com OR site:transfermarkt.com OR site:daleverde.com OR site:golmates.com OR site:depor.com)' },
    { category: "absences", query: pair + ' (lesionados OR bajas OR suspendidos OR lesiones OR injury OR injured OR suspended OR unavailable)' },
    { category: "recent_form", query: '(' + home + ' OR ' + away + ') (últimos resultados OR forma reciente OR racha OR recent form OR results)' },
    { category: "standings_h2h", query: pair + ' (tabla OR posiciones OR clasificación OR historial OR enfrentamientos OR standings OR "head to head")' }
  ].map(item => ({ ...item, competition: competition?.name || null }));
}
async function fetchRss(url, fetchImpl, engine) {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; BetInfo/1.0; +https://sfrisardi05.github.io/Bet-info/)", "Accept": "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(engine + " respondió HTTP " + response.status);
  return response.text();
}
async function searchEngine(engine, query, fetchImpl = fetch) {
  const url = new URL(engine === "Google News" ? GOOGLE_RSS : BING_RSS);
  url.searchParams.set("q", query);
  if (engine === "Google News") {
    url.searchParams.set("hl", "es-419");
    url.searchParams.set("gl", "AR");
    url.searchParams.set("ceid", "AR:es-419");
  } else {
    url.searchParams.set("format", "rss");
    url.searchParams.set("setlang", "es-AR");
  }
  try {
    const xml = await fetchRss(url, fetchImpl, engine);
    return { engine, items: parseSearchRss(xml, engine, 8), error: null };
  } catch (error) {
    return { engine, items: [], error: error.message };
  }
}
function independentSources(items) {
  return [...new Set(items.map(item => item.domain || item.source).filter(Boolean))];
}
async function searchMatchEvidence(competition, homeTeam, awayTeam, {
  fetchImpl = fetch, engines = ["Google News", "Bing News"], limit = 16, categories = ["lineups", "absences", "recent_form", "standings_h2h"]
} = {}) {
  if (!homeTeam || !awayTeam) {
    return { items: [], sourceCount: 0, errors: ["Se necesitan los dos equipos para investigar el partido."] };
  }
  const queries = buildQueries(competition, homeTeam, awayTeam).filter(item => categories.includes(item.category));
  const requests = await Promise.all(queries.flatMap(query =>
    engines.map(engine => searchEngine(engine, query.query, fetchImpl)
      .then(result => ({ ...result, category: query.category })))
  ));
  const seen = new Set();
  const items = requests.flatMap(result => result.items.map(item => ({
    ...item, category: result.category
  }))).filter(item => {
    const key = item.url.toLowerCase().split("?")[0];
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => {
    const dateA = Date.parse(a.publishedAt || "") || 0;
    const dateB = Date.parse(b.publishedAt || "") || 0;
    return dateB - dateA;
  }).slice(0, limit);
  return {
    items,
    sourceCount: independentSources(items).length,
    sources: independentSources(items),
    engines: engines.filter(engine => requests.some(result => result.engine === engine && !result.error)),
    errors: requests.filter(result => result.error).map(result => result.error),
    checkedAt: new Date().toISOString()
  };
}
async function searchLineupNews(competition, homeTeam, awayTeam, options = {}) {
  const result = await searchMatchEvidence(competition, homeTeam, awayTeam, { ...options, categories: ["lineups"] });
  return {
    source: "Búsqueda web multifuente",
    items: result.items.map(item => ({
      title: item.title, url: item.url, publishedAt: item.publishedAt,
      source: item.source, rssDescription: item.summary, domain: item.domain,
      sourceUrl: item.sourceUrl, engine: item.engine, researchCategory: item.category
    })),
    sourceCount: result.sourceCount,
    sources: result.sources,
    engines: result.engines,
    errors: result.errors,
    checkedAt: result.checkedAt,
    note: "Resultados encontrados en más de un buscador. Son pistas para contrastar; no se consideran confirmación oficial por sí solos."
  };
}
module.exports = { searchMatchEvidence, searchLineupNews, buildQueries, parseSearchRss, independentSources, articleUrl };
