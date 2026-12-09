const { getDailyFixtures: getPromiedosFixtures } = require("./providers/promiedos");
const { getDailyFixtures: getRotascoreFixtures, getMatchPage } = require("./providers/rotascore");
const { buildMatchPreview } = require("./matchPreview");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}
function key(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function sameTeam(a, b) {
  const x = key(a), y = key(b);
  return x === y || (x.length > 4 && y.length > 4 && (x.includes(y) || y.includes(x)));
}
function findMatch(fixtures, fixture) {
  return fixtures.find(item =>
    sameTeam(item.homeTeam, fixture.homeTeam) && sameTeam(item.awayTeam, fixture.awayTeam)
  ) || fixtures.find(item =>
    sameTeam(item.homeTeam, fixture.awayTeam) && sameTeam(item.awayTeam, fixture.homeTeam)
  );
}
(async () => {
  const date = process.env.MATCH_DATE || buenosAiresDate();
  try {
    const [primary, secondary] = await Promise.all([
      getPromiedosFixtures({ date }),
      getRotascoreFixtures({ date })
    ]);
    console.log("PROMIEDOS_FIXTURES=" + primary.data.length);
    console.log("ROTASCORE_FIXTURES=" + secondary.data.length);
    const candidates = primary.data.slice(0, 5);
    let matched = 0;
    for (const fixture of candidates) {
      const match = findMatch(secondary.data, fixture);
      if (!match) {
        console.log("ROTASCORE_MATCH=not_found | " + fixture.homeTeam + " vs " + fixture.awayTeam);
        continue;
      }
      matched++;
      console.log("ROTASCORE_MATCH=found | " + match.homeTeam + " vs " + match.awayTeam + " | " + match.url);
      try {
        const preview = await buildMatchPreview({
          ...fixture,
          url: match.url,
          providers: { getMatchPage: url => getMatchPage(url) }
        });
        console.log("ROTASCORE_PREVIEW=" + fixture.homeTeam + " vs " + fixture.awayTeam +
          " | lineup=" + preview.lineup.status +
          " | absences=" + preview.injuries.status +
          " | analysis=" + preview.analysis.status);
      } catch (error) {
        console.log("ROTASCORE_PAGE_ERROR=" + error.message);
      }
    }
    console.log("ROTASCORE_MATCHED=" + matched + "/" + candidates.length);
  } catch (error) {
    console.log("PORTAL_MATCH_CHECK_UNAVAILABLE=" + error.message);
  }
})();
