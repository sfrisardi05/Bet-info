function isFinished(fixture) {
  return ["FT", "AET", "PEN"].includes(fixture?.fixture?.status?.short);
}

function summarizeRecentFixtures(fixtures, teamId) {
  const recent = (Array.isArray(fixtures) ? fixtures : [])
    .filter(item => isFinished(item) && Number.isFinite(item.goals?.home) && Number.isFinite(item.goals?.away))
    .sort((a, b) => String(b.fixture?.date || "").localeCompare(String(a.fixture?.date || "")))
    .slice(0, 5);

  if (!recent.length) return { matches: 0, form: "", goalsFor: null, goalsAgainst: null, wins: 0, draws: 0, losses: 0 };

  let goalsFor = 0, goalsAgainst = 0, wins = 0, draws = 0, losses = 0;
  const form = [];
  for (const item of recent) {
    const isHome = item.teams?.home?.id === teamId;
    const scored = isHome ? item.goals.home : item.goals.away;
    const conceded = isHome ? item.goals.away : item.goals.home;
    goalsFor += scored;
    goalsAgainst += conceded;
    if (scored > conceded) { wins++; form.push("G"); }
    else if (scored === conceded) { draws++; form.push("E"); }
    else { losses++; form.push("P"); }
  }
  return {
    matches: recent.length,
    form: form.reverse().join(" · "),
    goalsFor: Number((goalsFor / recent.length).toFixed(2)),
    goalsAgainst: Number((goalsAgainst / recent.length).toFixed(2)),
    wins, draws, losses
  };
}

function poisson(lambda, goals) {
  let p = Math.exp(-lambda);
  for (let i = 1; i <= goals; i++) p *= lambda / i;
  return p;
}

function buildMatchAnalysis(homeFixtures, awayFixtures, homeId, awayId) {
  const home = summarizeRecentFixtures(homeFixtures, homeId);
  const away = summarizeRecentFixtures(awayFixtures, awayId);
  if (home.matches < 3 || away.matches < 3) {
    return {
      status: "insufficient_data",
      homeRecent: home,
      awayRecent: away,
      note: "Se necesitan al menos 3 partidos recientes válidos por equipo para estimar probabilidades."
    };
  }

  const homeExpected = Math.min(3.5, Math.max(0.2, (home.goalsFor + away.goalsAgainst) / 2));
  const awayExpected = Math.min(3.5, Math.max(0.2, (away.goalsFor + home.goalsAgainst) / 2));
  const homeP = Array.from({ length: 7 }, (_, i) => poisson(homeExpected, i));
  const awayP = Array.from({ length: 7 }, (_, i) => poisson(awayExpected, i));
  let h = 0, d = 0, a = 0, over25 = 0, btts = 0;
  for (let i = 0; i <= 6; i++) {
    for (let j = 0; j <= 6; j++) {
      const p = homeP[i] * awayP[j];
      if (i > j) h += p;
      else if (i === j) d += p;
      else a += p;
      if (i + j > 2) over25 += p;
      if (i > 0 && j > 0) btts += p;
    }
  }
  const round = value => Math.round(value * 100);
  const outcomes = [
    { label: "Victoria local", probability: round(h) },
    { label: "Empate", probability: round(d) },
    { label: "Victoria visitante", probability: round(a) }
  ];
  const scores = [];
  for (let i = 0; i <= 5; i++) for (let j = 0; j <= 5; j++) scores.push({ score: i + "-" + j, probability: homeP[i] * awayP[j] });
  scores.sort((x, y) => y.probability - x.probability);

  return {
    status: "estimated",
    method: "Modelo Poisson simple basado en goles recientes (hasta 5 partidos por equipo)",
    homeRecent: home,
    awayRecent: away,
    expectedGoals: { home: Number(homeExpected.toFixed(2)), away: Number(awayExpected.toFixed(2)) },
    outcomes,
    over25: round(over25),
    bothTeamsToScore: round(btts),
    likelyScores: scores.slice(0, 3).map(x => ({ score: x.score, probability: round(x.probability) })),
    note: "Estimación orientativa: muestra corta, no incorpora cuotas, alineaciones confirmadas ni todas las variables del partido. Los porcentajes pueden no sumar exactamente 100 por redondeo."
  };
}

module.exports = { summarizeRecentFixtures, buildMatchAnalysis };
