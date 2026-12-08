const { getFixtures } = require("./providers/apiFootball");
const { searchFreePortals } = require("./providers/freeNews");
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
  console.log("API-Football primero; portales gratuitos como respaldo cuando falten datos.\n");

  let successfulDates = 0;
  let planDateLimitReached = false;
  for (const date of dates) {
    try {
      const result = await getFixtures({ date });
      successfulDates += 1;
      for (const fixture of result.data) {
        const leagueId = fixture.league?.id;
        if (byLeague.has(leagueId)) byLeague.get(leagueId).push(formatFixture(fixture));
      }
    } catch (error) {
      console.error(`Fecha ${date}: ${error.message}`);
      if (error.message.includes("Free plans do not have access to this date")) {
        planDateLimitReached = true;
        console.log("Límite de fechas del plan gratuito detectado; se detienen las consultas para no gastar solicitudes innecesarias.\n");
        break;
      }
    }
  }

  for (const competition of competitions) {
    const fixtures = byLeague.get(competition.leagueId).sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );
    console.log(`## ${competition.name} — ${fixtures.length} partidos desde API-Football`);
    if (fixtures.length > 0) {
      for (const fixture of fixtures) {
        console.log(`- ${fixture.date} | ${fixture.home} vs ${fixture.away} | ${fixture.status}`);
      }
    } else {
      console.log("La API no aportó partidos para esta competición. Buscando noticias y datos contextuales en portales gratuitos...");
      const fallback = await searchFreePortals(competition, { limit: 5 });
      console.log(`Respaldo: ${fallback.source}`);
      if (fallback.error) {
        console.log(`No se pudo consultar el portal: ${fallback.error}`);
      } else if (fallback.items.length === 0) {
        console.log("No se encontraron notas. Partido/fixture: sin confirmar; no se inventan datos.");
      } else {
        for (const item of fallback.items) {
          console.log(`- ${item.title}`);
          console.log(`  Medio: ${item.source || "No identificado"} | Publicado: ${item.publishedAt || "fecha no disponible"}`);
          console.log(`  Fuente: ${item.url}`);
        }
      }
    }
    console.log("");
  }

  console.log(`Consultas API exitosas: ${successfulDates}. Límite de fechas detectado: ${planDateLimitReached ? "sí" : "no"}.\n`);
  console.log("Importante: los titulares de portales son contexto/noticias, no sustituyen un fixture oficial ni confirman por sí solos una formación o una baja.");
  if (successfulDates === 0 && !planDateLimitReached) process.exitCode = 1;
}

main().catch(error => {
  console.error("Error general:", error.message);
  process.exitCode = 1;
});
