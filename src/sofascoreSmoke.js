const { getDailyFixtures } = require("./providers/promiedos");
function dateTomorrow() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map(x => [x.type, x.value]));
  const d = new Date(v.year + "-" + v.month + "-" + v.day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function key(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function same(a, b) {
  const x = key(a), y = key(b);
  return x === y || (x.length > 4 && y.length > 4 && (x.includes(y) || y.includes(x)));
}
async function getJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Referer": "https://www.sofascore.com/", "Accept": "application/json, text/plain, */*" },
    signal: AbortSignal.timeout(12000)
  });
  const body = await response.text();
  if (!response.ok) throw new Error("HTTP " + response.status + " " + body.slice(0, 180));
  return JSON.parse(body);
}
(async () => {
  const date = process.env.MATCH_DATE || dateTomorrow();
  try {
    const [promiedos, score] = await Promise.all([
      getDailyFixtures({ date }),
      getJson("https://www.sofascore.com/api/v1/sport/football/scheduled-events/" + date)
    ]);
    const events = score.events || [];
    console.log("SOFASCORE_DATE=" + date + " | EVENTS=" + events.length);
    for (const fixture of promiedos.data.slice(0, 8)) {
      const event = events.find(e => same(e.homeTeam?.name, fixture.homeTeam) && same(e.awayTeam?.name, fixture.awayTeam));
      console.log("SOFASCORE_MATCH=" + (event ? "found" : "not_found") + " | " + fixture.homeTeam + " vs " + fixture.awayTeam);
      if (event) {
        console.log("SOFASCORE_EVENT_ID=" + event.id + " | status=" + event.status?.description);
        try {
          const lineup = await getJson("https://www.sofascore.com/api/v1/event/" + event.id + "/lineups");
          console.log("SOFASCORE_LINEUP_KEYS=" + Object.keys(lineup).join(","));
          console.log("SOFASCORE_LINEUP_CONFIRMED=" + lineup.confirmed);
          console.log("SOFASCORE_HOME_STARTERS=" + (lineup.home?.players || []).filter(x => x.substitute !== true).length);
          console.log("SOFASCORE_AWAY_STARTERS=" + (lineup.away?.players || []).filter(x => x.substitute !== true).length);
        } catch (error) { console.log("SOFASCORE_LINEUP_ERROR=" + error.message); }
        break;
      }
    }
  } catch (error) {
    console.log("SOFASCORE_UNAVAILABLE=" + error.message);
  }
})();
