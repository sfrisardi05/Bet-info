const { getFixtures } = require("./providers/apiFootball");
const competitions = require("./competitions");

function buenosAiresDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(date, days) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function formatFixture(fixture) {
  return {
    date: fixture.fixture?.date ?? null,
    status: fixture.fixture?.status?.short ?? null,
    home: fixture.teams?.home?.name ?? "Por definir",
    away: fixture.teams?.away?.name ?? "Por definir",
    venue: fixture.fixture?.venue?.name ?? null,
    fixtureId: fixture.fixture?.id ?? null
  };
}

async function main() {
  const from = buenosAiresDate();
  const to = addDays(from, 7);
  console.log(`Partidos entre ${from} y ${to} (hora de Argentina)\n`);

  let successes = 0;
  for (const competition of competitions) {
    try {
      const result = await getFixtures({
        from,
        to,
        league: competition.leagueId,
        season: competition.season
      });
      successes += 1;
      const fixtures = result.data.map(formatFixture).sort((a, b) =>
        String(a.date).localeCompare(String(b.date))
      );
      console.log(`## ${competition.name} — ${fixtures.length} partidos`);
      if (fixtures.length === 0) {
        console.log("La API no devolvió partidos para este período.");
      } else {
        for (const fixture of fixtures) {
          console.log(`- ${fixture.date} | ${fixture.home} vs ${fixture.away} | ${fixture.status}`);
        }
      }
      console.log("");
    } catch (error) {
      console.error(`## ${competition.name} — ERROR: ${error.message}\n`);
    }
  }

  console.log(`Consulta terminada: ${successes}/${competitions.length} competiciones consultadas correctamente.`);
  if (successes === 0) process.exitCode = 1;
}

main();
