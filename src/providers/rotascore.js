const BASE = "https://www.rotascore.com/en";

function decode(value = "") {
  return value.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"').replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
function plain(html = "") {
  return decode(String(html).replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h1|h2|h3|h4|section|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();
}
function competitionFor(label) {
  const value = String(label || "").toLowerCase();
  if (value.includes("champions league")) return { name: "UEFA Champions League", leagueId: 2, season: 2026 };
  if (value.includes("premier league")) return { name: "Premier League", leagueId: 39, season: 2026 };
  if (value.includes("la liga") || value.includes("laliga")) return { name: "LaLiga", leagueId: 140, season: 2026 };
  if (value.includes("liga profesional") || value.includes("primera división argentina") || value.includes("primera division argentina")) return { name: "Liga Profesional Argentina", leagueId: 128, season: 2026 };
  return null;
}
async function getDailyFixtures({ date, fetchImpl = fetch } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) throw new Error("Fecha inválida para buscar partidos.");
  const url = BASE + "/matches/" + date;
  const response = await fetchImpl(url, { headers: { "User-Agent": "Mozilla/5.0 Bet-info/1.0" }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Rotascore respondió HTTP " + response.status);
  const html = await response.text();
  const matches = [];
  const anchorRe = /<a\b([^>]*href=["']([^"']*\/en\/match\/[^"']+)["'][^>]*)>([\s\S]*?)<\/a>/gi;
  let found;
  while ((found = anchorRe.exec(html))) {
    const href = decode(found[2]);
    const label = plain(found[3]).replace(/\s+/g, " ").trim();
    const before = html.slice(0, found.index);
    const headings = [...before.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)];
    const leagueLabel = headings.length ? plain(headings[headings.length - 1][1]) : "";
    const competition = competitionFor(leagueLabel);
    if (!competition) continue;
    const timeMatch = label.match(/^(.*?)\s+(\d{1,2}:\d{2})\s+(.*?)$/);
    let home = "", away = "", kickoff = null;
    if (timeMatch) { home = timeMatch[1].trim(); kickoff = timeMatch[2]; away = timeMatch[3].trim(); }
    else {
      const title = found[1].match(/title=["']([^"']+)["']/i);
      const text = decode(title?.[1] || label);
      const pair = text.split(/\s+vs\.?\s+|\s+-\s+/i);
      if (pair.length >= 2) [home, away] = [pair[0].trim(), pair.slice(1).join(" - ").trim()];
    }
    if (!home || !away || home.length > 55 || away.length > 55) continue;
    const matchUrl = new URL(href, "https://www.rotascore.com").toString();
    if (matches.some(item => item.url === matchUrl)) continue;
    matches.push({ fixtureId: matchUrl, competition, homeTeam: home, awayTeam: away, date: date + "T00:00:00-03:00", kickoff, url: matchUrl, source: "Rotascore" });
  }
  return { source: "Rotascore", data: matches };
}
async function getMatchPage(url, fetchImpl = fetch) {
  const parsed = new URL(url);
  if (parsed.hostname !== "www.rotascore.com" || !parsed.pathname.includes("/en/match/")) throw new Error("URL de partido no permitida.");
  const response = await fetchImpl(parsed, { headers: { "User-Agent": "Mozilla/5.0 Bet-info/1.0" }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("No se pudo abrir la ficha del partido (HTTP " + response.status + ").");
  const html = await response.text();
  const text = plain(html);
  return { url: parsed.toString(), text, html, fetchedAt: new Date().toISOString() };
}
module.exports = { getDailyFixtures, getMatchPage, plain, competitionFor };
