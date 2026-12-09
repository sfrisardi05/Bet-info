const test = require("node:test");
const assert = require("node:assert/strict");
const { kickoffDate, isWithinUpcomingWindow } = require("../src/timeWindow");

const now = new Date("2026-12-09T20:00:00.000Z"); // 17:00 en Argentina

test("incluye partidos que comienzan dentro de los próximos 60 minutos", () => {
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-09", kickoff: "17:30" }, now), true);
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-09", kickoff: "18:00" }, now), true);
});

test("excluye partidos que comienzan en más de una hora", () => {
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-09", kickoff: "18:01" }, now), false);
});

test("excluye partidos ya comenzados y los que empiezan ahora", () => {
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-09", kickoff: "16:59" }, now), false);
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-09", kickoff: "17:00" }, now), false);
});

test("interpreta correctamente un partido del día siguiente en hora argentina", () => {
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-10", kickoff: "17:30" }, now), false);
  assert.equal(kickoffDate({ date: "2026-12-09", kickoff: "17:30" }).toISOString(), "2026-12-09T20:30:00.000Z");
});

test("rechaza fechas u horarios inválidos", () => {
  assert.equal(kickoffDate({ date: "fecha", kickoff: "17:30" }), null);
  assert.equal(isWithinUpcomingWindow({ date: "2026-12-09", kickoff: "sin horario" }, now), false);
});
