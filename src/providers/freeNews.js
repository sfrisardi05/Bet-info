const BASE = "https://news.google.com/rss/search";

const SOURCES = {
  128: {
    label: "Portales argentinos (TyC Sports y Olé)",
    query: '("Liga Profesional" OR "fútbol argentino") (fixture OR fecha OR partidos OR bajas OR lesionados OR formación) (site:tycsports.com OR site:ole.com.ar)'
  },
  39: {
    label: "Portales Premier League (BBC Sport, ESPN y Sky Sports)",
    query: '(Premier League) (fixtures OR team news OR injury OR lineup) (site:bbc.com/sport OR site:espn.com OR site:skysports.com)'
  },
  140: {
    label: "Portales LaLiga (AS, Marca y ESPN)",
    query: '(LaLiga OR Liga española) (partidos OR lesionados OR alineaciones OR bajas) (site:as.com OR site:marca.com OR site:espn.com)'
  },
  2: {
    label: "Portales UEFA Champions League (UEFA, BBC Sport y ESPN)",
    query: '("Champions League") (fixtures OR team news OR injury OR lineup OR partidos) (site:uefa.com OR site:bbc.com/sport OR site:espn.com)'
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

async function searchFreePortals(competition, { limit = 5 } = {}) {
  const source = SOURCES[competition.leagueId];
  if (!source) return { source: "Portales gratuitos", items: [], error: "No hay búsqueda configurada para esta competición." };

  const url = new URL(BASE);
  url.searchParams.set("q", source.query);
  url.searchParams.set("hl", "es-419");
  url.searchParams.set("gl", "AR");
  url.searchParams.set("ceid", "AR:es-419");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Bet-info/0.1 (free football information prototype)" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("RSS respondió HTTP " + response.status);
    const xml = await response.text();
    const items = [...xml.matchAll(/<item>([\\s\\S]*?)<\\/item>/gi)]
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

    return { source: source.label + " vía Google News RSS", items, error: null };
  } catch (error) {
    return { source: source.label, items: [], error: error.message };
  }
}

module.exports = { searchFreePortals };
