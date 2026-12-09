const BASE = "https://www.promiedos.com.ar";

function decode(value = "") {
  return String(value).replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"').replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
function plain(html = "") {
  return decode(String(html).replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h1|h2|h3|h4|section|tr|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();
}
const COMPETITIONS = [
  ["FIFA Intercontinental Cup", /fifa intercontinental cup|copa intercontinental|intercontinental cup/i, null, "fifa.intercontinental_cup"],
  ["FIFA Club World Cup", /fifa club world cup|mundial de clubes/i, null, "fifa.cwc"],
  ["Liga Profesional - Reserva", /liga profesional\s*-\s*reserva/i, 128],
  ["Liga Profesional", /liga profesional/i, 128],
  ["Primera Nacional", /primera nacional/i, 129],
  ["Copa Argentina", /copa argentina/i, 130],
  ["Primera B Metropolitana", /primera b( metropolitana| metro)/i, 131],
  ["Primera C", /primera c/i, 132],
  ["Federal A", /federal a/i, 133],
  ["UEFA Champions League", /champions league/i, 2],
  ["UEFA Europa League", /europa league/i, 3],
  ["UEFA Conference League", /conference league/i, 848],
  ["Premier League", /premier league/i, 39],
  ["LaLiga", /laliga|la liga/i, 140],
  ["Serie A", /serie a/i, 135],
  ["Bundesliga", /bundesliga/i, 78],
  ["Ligue 1", /ligue 1/i, 61],
  ["Copa Libertadores", /libertadores/i, 13],
  ["Copa Sudamericana", /sudamericana/i, 11],
  ["Liga BetPlay", /liga betplay/i, 239],
  ["Brasileirao", /brasileirao|brasileirão/i, 71]
];
function competitionFromContext(context = "") {
  let selected = null, selectedAt = -1;
  for (const [name, pattern, leagueId, slug] of COMPETITIONS) {
    const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
    let match;
    while ((match = re.exec(context))) {
      if (match.index > selectedAt) {
        selectedAt = match.index;
        selected = { name, leagueId, season: 2026, ...(slug ? { slug } : {}) };
      }
    }
  }
  return selected;
}
function dateFromContext(context = "", year = 2026) {
  const dates = [...context.matchAll(/\b(\d{2})\/(\d{2})\b/g)];
  if (!dates.length) return null;
  const last = dates[dates.length - 1];
  return year + "-" + last[2] + "-" + last[1];
}
function extractFixtures(html, date) {
  const matches = [];
  const anchorRe = /<a\b([^>]*href=["']([^"']*\/game\/[^"']+)["'][^>]*)>([\s\S]*?)<\/a>/gi;
  let found;
  while ((found = anchorRe.exec(html))) {
    const label = plain(found[3]).replace(/\s+/g, " ").trim();
    const match = label.match(/^(\d{1,2}:\d{2})\s+(.+?)\s+VS\s+(.+?)$/i);
    if (!match) continue;
    const beforeHtml = html.slice(0, found.index);
    const before = plain(beforeHtml);
    const fixtureDate = dateFromContext(before, Number(date.slice(0, 4)));
    if (fixtureDate !== date) continue;
    const labels = [...beforeHtml.matchAll(/<div class="[^"]*label_block[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)];
    const headings = [...beforeHtml.matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi)];
    const currentHeading = labels.length ? plain(labels[labels.length - 1][1])
      : headings.length ? plain(headings[headings.length - 1][1]) : "";
    const competition = competitionFromContext(currentHeading);
    if (!competition) continue;
    const url = new URL(decode(found[2]), BASE).toString();
    if (!url.startsWith(BASE + "/game/") || matches.some(item => item.url === url)) continue;
    matches.push({
      fixtureId: url, competition, homeTeam: match[2].trim(), awayTeam: match[3].trim(),
      date: date + "T00:00:00-03:00", kickoff: match[1], url, source: "Promiedos"
    });
  }
  return matches;
}
async function getDailyFixtures({ date, fetchImpl = fetch } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) throw new Error("Fecha inválida para buscar partidos.");
  const response = await fetchImpl(BASE + "/calendario", {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Bet-info/1.0)", "Accept-Language": "es-AR,es;q=0.9" },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error("Promiedos respondió HTTP " + response.status);
  const html = await response.text();
  const data = extractFixtures(html, date);
  return { source: "Promiedos", data };
}
async function getMatchPage(url, fetchImpl = fetch) {
  const parsed = new URL(url);
  if (parsed.hostname !== "www.promiedos.com.ar" || !parsed.pathname.startsWith("/game/")) throw new Error("URL de partido no permitida.");
  const response = await fetchImpl(parsed, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Bet-info/1.0)" },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("No se pudo abrir la ficha del partido en Promiedos (HTTP " + response.status + ").");
  const html = await response.text();
  return { url: parsed.toString(), text: plain(html), html, fetchedAt: new Date().toISOString() };
}
module.exports = { getDailyFixtures, getMatchPage, plain, extractFixtures, competitionFromContext };
