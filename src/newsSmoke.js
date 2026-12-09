const { getDailyFixtures } = require("./providers/promiedos");
const { searchLineupNews } = require("./providers/freeNews");
function dateTomorrow() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(p.map(x => [x.type, x.value]));
  const d = new Date(v.year + "-" + v.month + "-" + v.day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
(async () => {
  const date = process.env.MATCH_DATE || dateTomorrow();
  try {
    const fixtures = (await getDailyFixtures({ date })).data.slice(0, 3);
    for (const f of fixtures) {
      console.log("\\nNEWS_MATCH=" + f.homeTeam + " vs " + f.awayTeam + " | " + f.competition.name);
      const result = await searchLineupNews(f.competition, f.homeTeam, f.awayTeam, { limit: 8 });
      console.log("NEWS_SOURCE=" + result.source + " | NEWS_COUNT=" + result.items.length);
      const candidates = result.items.filter(item => /alineaciones|lineup|formaciones|team news|probable/i.test(item.title)).slice(0, 3);
      for (const item of candidates) {
        console.log("NEWS_ITEM=" + item.source + " | " + item.title);
        try {
          const response = await fetch(item.url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12000) });
          const body = await response.text();
          console.log("NEWS_FINAL=" + response.status + " | " + response.url + " | " + (response.headers.get("content-type") || "unknown") + " | chars=" + body.length);
          console.log("NEWS_BODY=" + body.replace(/\\s+/g, " ").slice(0, 500));
        } catch (error) { console.log("NEWS_FOLLOW_ERROR=" + error.message); }
      }
    }
  } catch (error) {
    console.log("NEWS_SMOKE_UNAVAILABLE=" + error.message);
  }
})();
