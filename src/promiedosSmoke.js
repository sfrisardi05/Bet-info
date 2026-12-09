const BASE = "https://api.promiedos.com.ar";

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
    const response = await fetch(BASE + "/games/today", { headers: { "Referer": "https://www.promiedos.com.ar/", "Origin": "https://www.promiedos.com.ar", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
    console.log("PROMIEDOS_API_HTTP=" + response.status);
    if (!response.ok) throw new Error("Promiedos API respondió HTTP " + response.status);
    const data = await response.json();
    console.log("PROMIEDOS_API_KEYS=" + Object.keys(data).join(","));
    console.log("PROMIEDOS_API_SAMPLE=" + JSON.stringify(data).slice(0, 700));
    const leagues = Array.isArray(data.leagues) ? data.leagues : [];
    const games = leagues.flatMap(league => (league.games || []).map(game => ({ league, game })));
    console.log("PROMIEDOS_API_STATUS=available");
    console.log("PROMIEDOS_DATE=" + date);
    console.log("PROMIEDOS_LEAGUES=" + leagues.length);
    console.log("PROMIEDOS_GAMES=" + games.length);
    for (const item of games.slice(0, 10)) {
      const teams = item.game.teams || [];
      console.log(item.game.start_time + " | " + item.league.name + " | " + teams.map(t => t.short_name || t.name).join(" vs ") + " | id=" + item.game.id);
    }
    const first = games[0]?.game;
    if (!first) {
      const known = await fetch(BASE + "/gamecenter/eicieac", { headers: { "Referer": "https://www.promiedos.com.ar/", "Origin": "https://www.promiedos.com.ar", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
      console.log("KNOWN_GAMECENTER_HTTP=" + known.status);
      if (known.ok) console.log("KNOWN_GAMECENTER_SAMPLE=" + (await known.text()).slice(0, 1400));
    }
    if (first?.id) {
      const detailResponse = await fetch(BASE + "/gamecenter/" + first.id, { signal: AbortSignal.timeout(15000) });
      console.log("PROMIEDOS_GAMECENTER_HTTP=" + detailResponse.status);
      if (detailResponse.ok) {
        const detail = await detailResponse.json();
        const game = detail.game || {};
        const lineupTeams = game.players?.lineups?.teams || [];
        console.log("GAMECENTER_KEYS=" + Object.keys(detail).join(","));
        console.log("GAME_KEYS=" + Object.keys(game).join(","));
        console.log("GAMECENTER_HAS_LINEUPS=" + (lineupTeams.length > 0));
        for (const team of lineupTeams) {
          console.log("LINEUP_TEAM=" + team.name + "; starters=" + (team.starting || []).length + "; bench=" + (team.bench || []).length);
          console.log("LINEUP_NAMES=" + (team.starting || []).slice(0, 3).map(p => p.name).join(", "));
        }
        console.log("GAME_INFO=" + JSON.stringify(game.game_info || []));
      }
    }
  } catch (error) {
    console.log("PROMIEDOS_API_STATUS=unavailable");
    console.log("PROMIEDOS_API_ERROR=" + error.message);
  }
})();
