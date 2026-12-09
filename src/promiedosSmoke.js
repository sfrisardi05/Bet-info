const { getDailyFixtures, getMatchPage } = require("./providers/promiedos");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

(async () => {
  const date = process.env.MATCH_DATE || buenosAiresDate();
  try {
    const result = await getDailyFixtures({ date });
    console.log("PROMIEDOS_LIVE_STATUS=available");
    console.log("PROMIEDOS_DATE=" + date);
    console.log("PROMIEDOS_FIXTURES=" + result.data.length);
    for (const fixture of result.data.slice(0, 10)) {
      console.log(fixture.kickoff + " | " + fixture.competition.name + " | " + fixture.homeTeam + " vs " + fixture.awayTeam);
    }
    const first = result.data[0];
    if (first) {
      try {
        const page = await getMatchPage(first.url);
        console.log("PROMIEDOS_MATCH_PAGE=available");
        console.log("PROMIEDOS_MATCH_TEXT_LENGTH=" + page.text.length);
        for (const term of ["alineación", "formación", "estadísticas", "tabla", "lesionados", "ausentes", "missing", "starting lineup", "probable", "confirmed"]) {
          if (page.text.toLowerCase().includes(term)) console.log("MATCH_PAGE_HAS=" + term);
        }
        console.log("PROMIEDOS_MATCH_TEXT_SAMPLE=" + page.text.slice(0, 1200).replace(/\s+/g, " "));
      } catch (error) {
        console.log("PROMIEDOS_MATCH_PAGE=unavailable");
        console.log("PROMIEDOS_MATCH_ERROR=" + error.message);
      }
    }
    if (!result.data.length) console.log("Promiedos respondió, pero el parser no encontró partidos para esa fecha.");
  } catch (error) {
    console.log("PROMIEDOS_LIVE_STATUS=unavailable");
    console.log("PROMIEDOS_ERROR=" + error.message);
  }
})();
