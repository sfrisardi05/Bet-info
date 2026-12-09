const { getDailyFixtures } = require("./providers/promiedos");
const { searchLineupNews } = require("./providers/freeNews");
const { readArticle } = require("./ai/analyzeArticles");
function buenosAiresDate() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(p.map(x => [x.type, x.value]));
  return v.year + "-" + v.month + "-" + v.day;
}
(async () => {
  const date = process.env.MATCH_DATE || buenosAiresDate();
  try {
    const fixtures = (await getDailyFixtures({ date })).data.slice(0, 3);
    for (const f of fixtures) {
      console.log("\\nNEWS_MATCH=" + f.homeTeam + " vs " + f.awayTeam);
      const result = await searchLineupNews(f.competition, f.homeTeam, f.awayTeam, { limit: 8 });
      console.log("NEWS_SOURCE=" + result.source + " | NEWS_COUNT=" + result.items.length);
      const candidates = result.items.filter(item => /alineaciones|lineup|formaciones|bajas|team news/i.test(item.title)).slice(0, 3);
      for (const item of candidates) {
        console.log("NEWS_ITEM=" + item.source + " | " + item.title);
        try {
          const response = await fetch(item.url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000) });
          console.log("NEWS_REDIRECT=" + response.status + " | location=" + (response.headers.get("location") || "none") + " | type=" + (response.headers.get("content-type") || "unknown"));
          console.log("NEWS_REDIRECT_BODY=" + (await response.text()).replace(/\\s+/g, " ").slice(0, 350));
        } catch (error) { console.log("NEWS_REDIRECT_ERROR=" + error.message); }
        const article = await readArticle(item);
        console.log("ARTICLE_READ=" + (article.articleTextSource || "unavailable") + " | chars=" + (article.articleText || "").length + " | " + (article.readError || "ok"));
        console.log("ARTICLE_TEXT=" + String(article.articleText || "").replace(/\\s+/g, " ").slice(0, 600));
      }
      if (result.error) console.log("NEWS_ERROR=" + result.error);
    }
  } catch (error) {
    console.log("NEWS_SMOKE_UNAVAILABLE=" + error.message);
  }
})();
