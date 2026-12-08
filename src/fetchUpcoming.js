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
    away: fixture.teams?.away?.name ?? "Por definir"
  };
}

async function main() {
  const start = buenosAiresDate();
  const dates = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const byLeague = new Map(competitions.map(item => [item.leagueId, []]));

  console.log(`Partidos entre ${dates[0]} y ${dates[dates.length - 1]} (hora de Argentina)`);
  console.log("Consulta por fecha para evitar pedir temporadas restringidas.\n");

  let successfulDates = 0;
  for (const date of dates) {
    try {
      const result = await getFixtures({ date });
      successfulDates += 1;
      for (const fixture of result.data) {
        const leagueId = fixture.league?.id;
        if (byLeague.has(leagueId)) byLeague.get(leagueId).push(formatFixture(fixture));
      }
    } catch (error) {
      console.error(`Fecha ${date}: ERROR: ${error.message}`);
    }
  }

  for (const competition of competitions) {
    const fixtures = byLeague.get(competition.leagueId).sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );
    console.log(`## ${competition.name} — ${fixtures.length} partidos`);
    if (fixtures.length === 0) {
      console.log("No se encontraron partidos en las fechas consultadas.");
    } else {
      for (const fixture of fixtures) {
        console.log(`- ${fixture.date} | ${fixture.home} vs ${fixture.away} | ${fixture.status}`);
      }
    }
    console.log("");
  }

  console.log(`Consultas por fecha exitosas: ${successfulDates}/${dates.length}. Consumo máximo: ${dates.length} solicitudes.`);
  if (successfulDates === 0) process.exitCode = 1;
}

main();
