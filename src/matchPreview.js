const { getMatchPage, plain } = require("./providers/rotascore");
const { searchLineupNews } = require("./providers/freeNews");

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
function extractLineups(text, home, away) {
  const start = text.toLowerCase().lastIndexOf("starting lineup");
  if (start < 0) return { status: "unavailable", data: [] };
  const tail = text.slice(start + "starting lineup".length);
  const end = ["related matches", "create your lineup", "follow "].map(term => tail.toLowerCase().indexOf(term))
    .filter(index => index >= 0);
  const section = end.length ? tail.slice(0, Math.min(...end)) : tail.slice(0, 1600);
  const names = section.split("\n").map(x => x.replace(/^[-•*\d. ]+/, "").trim())
    .filter(x => x && x.length > 2 && x.length < 45 &&
      !/^(lineups|starting lineup|missing players|no missing players|team matches|form|related matches|show more)$/i.test(x) &&
      !/\b(injured|suspended|matches missed|expected return|goalkeeper|defender|forward|midfielder)\b/i.test(x));
  const unique = [...new Set(names)];
  if (unique.length < 22) return { status: "unavailable", data: [] };
  const notAnnounced = /line.?ups? not announced yet/i.test(text);
  return {
    status: notAnnounced ? "probable_from_portal" : "confirmed_from_portal",
    source: "Rotascore",
    data: [
      { team: { name: home }, formation: null, startXI: unique.slice(0, 11).map(name => ({ player: { name }, certainty: notAnnounced ? "probable" : "confirmed" })), substitutes: [] },
      { team: { name: away }, formation: null, startXI: unique.slice(11, 22).map(name => ({ player: { name }, certainty: notAnnounced ? "probable" : "confirmed" })), substitutes: [] }
    ]
  };
}
function extractAbsences(text, home, away) {
  const start = text.toLowerCase().lastIndexOf("missing players");
  if (start < 0) return [];
  const tail = text.slice(start + "missing players".length);
  const end = ["starting lineup", "team matches", "form"].map(term => tail.toLowerCase().indexOf(term)).filter(index => index >= 0);
  const section = end.length ? tail.slice(0, Math.min(...end)) : tail.slice(0, 700);
  if (/no missing players/i.test(section)) return [];
  const items = [];
  for (const line of section.split("\n").map(x => x.trim()).filter(Boolean)) {
    const match = line.match(/^(.{2,50}?)\s+(Injured|Suspended|Doubtful|Unavailable|In doubt)\s*:?\s*(.*)$/i);
    if (!match) continue;
    const reason = (match[1] + " " + match[3]).trim();
    const player = match[1].trim();
    items.push({ team: { name: "Equipo por confirmar" }, player: { name: player, reason: match[2] + (match[3] ? ": " + match[3] : "") }, certainty: "reported_by_portal", source: "Rotascore" });
  }
  return items;
}
function extractNewsEvidence(articles = []) {
  return articles.slice(0, 8).map(item => ({
    name: item.source || "Portal deportivo",
    url: item.url,
    title: item.title,
    publishedAt: item.publishedAt || null,
    summary: plain(item.rssDescription || "").slice(0, 300)
  }));
}
async function buildMatchPreview({ competition, homeTeam, awayTeam, url, fixtureId, providers = {} }) {
  const getPage = providers.getMatchPage || getMatchPage;
  const searchNews = providers.searchLineupNews || searchLineupNews;
  const page = await getPage(url || fixtureId);
  const text = page.text || plain(page.html || "");
  const scenario = extractPreview(text, homeTeam, awayTeam);
  const lineup = extractLineups(text, homeTeam, awayTeam);
  const absences = extractAbsences(text, homeTeam, awayTeam);
  let articles = [];
  try {
    const result = await searchNews(competition, homeTeam, awayTeam, { limit: 8 });
    articles = result.items || [];
  } catch { /* The match portal remains the primary source if news search is unavailable. */ }
  const facts = scenario ? scenario.split(/(?<=[.!?])\s+/).filter(x => x.length > 35).slice(0, 5) : [];
  const analysis = scenario ? {
    status: "portal_based",
    scenario,
    factors: facts.slice(0, 4),
    confidence: facts.length >= 3 ? "media" : "baja",
    sourceCount: 1 + articles.length,
    note: null
  } : { status: "unavailable", scenario: null, factors: [], confidence: "baja" };
  const injuries = { status: absences.length ? "reported_by_portal" : "unavailable", source: absences.length ? "Rotascore" : null, data: absences };
  return {
    lineup, injuries, analysis,
    sources: [{ name: "Rotascore", url: page.url || url }, ...extractNewsEvidence(articles)]
  };
}
module.exports = { buildMatchPreview, extractPreview, extractLineups, extractAbsences, extractNewsEvidence };
