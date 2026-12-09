const { getDailyFixtures } = require("./providers/promiedos");
const { getMatchData } = require("./providers/espn");
function dateTomorrow() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map(x => [x.type, x.value]));
  const d = new Date(v.year + "-" + v.month + "-" + v.day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
(async () => {
  const date = process.env.MATCH_DATE || dateTomorrow();
  try {
    const fixtures = (await getDailyFixtures({ date })).data.slice(0, 5);
    console.log("ESPN_DATE=" + date + " | PROMIEDOS_FIXTURES=" + fixtures.length);
    for (const fixture of fixtures) {
      const result = await getMatchData({
        date, competition: fixture.competition,
        homeTeam: fixture.homeTeam, awayTeam: fixture.awayTeam
      });
      console.log("ESPN_PROVIDER=" + result.status + " | " + fixture.homeTeam + " vs " + fixture.awayTeam +
        " | analysis=" + (result.analysis?.status || "unavailable") +
        " | factors=" + (result.analysis?.factors?.length || 0) +
        (result.error ? " | error=" + result.error : ""));
    }
  } catch (error) {
    console.log("ESPN_SMOKE_UNAVAILABLE=" + error.message);
  }
})();
