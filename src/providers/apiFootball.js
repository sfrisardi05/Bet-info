const BASE_URL = "https://v3.football.api-sports.io";

function getApiKey() {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) {
    throw new Error("Falta configurar la variable de entorno API_FOOTBALL_KEY.");
  }
  return key;
}

async function request(endpoint, params = {}) {
  const url = new URL(BASE_URL + endpoint);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url, {
    headers: { "x-apisports-key": getApiKey() },
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`API-Football respondió HTTP ${response.status}.`);
  }

  const payload = await response.json();
  if (payload.errors && Object.keys(payload.errors).length > 0) {
    throw new Error("API-Football devolvió errores: " + JSON.stringify(payload.errors));
  }

  return {
    provider: "API-Football",
    fetchedAt: new Date().toISOString(),
    results: payload.results ?? 0,
    data: payload.response ?? []
  };
}

function getStatus() {
  return request("/status");
}

function getFixtures({ date, from, to, league, season, timezone } = {}) {
  if (!date && (!from || !to)) {
    throw new Error("Para consultar partidos se requiere date o el rango from/to.");
  }
  return request("/fixtures", { date, from, to, league, season, timezone });
}

// Para la forma reciente usamos el historial global del equipo. El filtro
// season puede dejar afuera partidos disputados en otras competiciones.
function getRecentFixtures({ team, last = 5 }) {
  if (!team) throw new Error("Se requiere el ID del equipo (team).");
  return request("/fixtures", { team, last, timezone: "America/Argentina/Buenos_Aires" });
}

function getInjuries({ fixture }) {
  if (!fixture) throw new Error("Se requiere el ID del partido (fixture).");
  return request("/injuries", { fixture });
}

function getLineups({ fixture }) {
  if (!fixture) throw new Error("Se requiere el ID del partido (fixture).");
  return request("/fixtures/lineups", { fixture });
}

module.exports = { getStatus, getFixtures, getRecentFixtures, getInjuries, getLineups };
