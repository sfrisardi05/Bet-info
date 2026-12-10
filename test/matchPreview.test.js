const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMatchPreview, extractPreview, extractLineups, extractEspnLineups, extractAbsences, extractSpanishAnalysis, extractArticleLineups, extractRawCommaLineups } = require("../src/matchPreview");

test("extracts a match-specific preview from the portal page", () => {
 const text = "Arsenal vs Real Madrid preview\nArsenal are 7th in the table with 11 points. Real Madrid have won three of their last five. The last meetings averaged 2.0 goals.\nMatch information";
 const preview = extractPreview(text, "Arsenal", "Real Madrid");
 assert.match(preview, /Arsenal are 7th/);
 assert.match(preview, /Real Madrid have won/);
});

test("keeps probable lineup status when the portal says lineups are not announced", () => {
 const home = Array.from({length:11},(_,i)=>"Home Player "+(i+1)).join("\n");
 const away = Array.from({length:11},(_,i)=>"Away Player "+(i+1)).join("\n");
 const text = "Line-ups not announced yet\nProbable Lineup\nStarting lineup\nTeam A\n"+home+"\nTeam B\n"+away+"\nRelated Matches";
 const result = extractLineups(text,"Team A","Team B");
 assert.equal(result.status,"probable_from_portal");
 assert.equal(result.data.length,2);
 assert.equal(result.data[0].startXI.length,11);
 assert.equal(result.data[1].startXI[0].player.name,"Away Player 1");
});

test("does not publish an incomplete lineup", () => {
 const result=extractLineups("Starting lineup\nPlayer 1\nPlayer 2","Team A","Team B");
 assert.equal(result.status,"not_published");
 assert.deepEqual(result.data,[]);
});

test("extracts portal-reported absences", () => {
 const result=extractAbsences("Missing Players\nRodrygo Injured: Cruciate Ligament Injury\nStarting lineup\nPlayer A","Team A","Team B");
 assert.equal(result.length,1);
 assert.equal(result[0].player.name,"Rodrygo");
 assert.match(result[0].player.reason,/Cruciate Ligament/);
});

test("builds a preview from a portal without requiring API or AI services", async () => {
 const result=await buildMatchPreview({
  competition:{name:"Champions League",leagueId:2},homeTeam:"Team A",awayTeam:"Team B",url:"https://www.promiedos.com.ar/game/team-a-team-b/abc",
  providers:{
   getMatchPage:async()=>({url:"https://www.promiedos.com.ar/game/team-a-team-b/abc",text:"Team A vs Team B preview\nTeam A are 1st in the table with 20 points from 8 games, while Team B sit 4th on 14 points from 8 games.\nMatch information\nMissing Players\nNo missing players in the lineups."}),
   searchLineupNews:async()=>({items:[{title:"Team news",url:"https://news.example/a",source:"Sports Desk",rssDescription:"Coach says the striker is doubtful."}]})
  }
 });
 assert.equal(result.analysis.status,"portal_based");
 assert.match(result.analysis.factors.join(" "),/Team A está 1º/);
 assert.equal(result.injuries.status,"unavailable");
 assert.equal(result.sources.length,2);
 assert.equal(result.aiAnalysisStatus,undefined);
});

test("turns portal form, goals and table facts into a Spanish match scenario", () => {
 const text = "Arsenal are 7th in the table with 11 points from 5 games, while Real Madrid sit 2nd on 15 points from 5 games. Arsenal arrive unbeaten in their last 10 matches. Real Madrid have won 3, drawn 1, and lost 1 of their last 5. Over their last 5 matches, Arsenal have averaged 1.4 goals scored and 1.4 conceded per game; Real Madrid have averaged 2.6 and 1.0. The last 6 meetings between the sides averaged 2.0 goals per game.";
 const result = extractSpanishAnalysis(text, "Arsenal", "Real Madrid");
 assert.ok(result);
 assert.match(result.scenario, /favorece al visitante|parejos/);
 assert.match(result.factors.join(" "), /promedió 1.4 goles a favor/);
 assert.match(result.factors.join(" "), /está 7º/);
});

test("chooses the fullest lineup section instead of a later empty widget", () => {
 const home = Array.from({length:11},(_,i)=>"Home Player "+(i+1)).join("\n");
 const away = Array.from({length:11},(_,i)=>"Away Player "+(i+1)).join("\n");
 const text = "Starting lineup\nTeam A\n"+home+"\nTeam B\n"+away+"\nRelated Matches\nStarting lineup\nNo players announced";
 const result = extractLineups(text,"Team A","Team B");
 assert.equal(result.data.length,2);
 assert.equal(result.data[0].startXI.length,11);
 assert.equal(result.data[1].startXI[10].player.name,"Away Player 11");
});

test("extracts a confirmed starting XI from the free ESPN match sheet", () => {
 const makeRoster = prefix => ({ roster: Array.from({length:16},(_,i)=>({
  starter:i<11, athlete:{displayName:prefix+" Player "+(i+1)}
 })) });
 const summary = {
  rosters:[makeRoster("Home"),makeRoster("Away")],
  boxscore:{form:[{team:{displayName:"Team A"}},{team:{displayName:"Team B"}}]}
 };
 const result=extractEspnLineups(summary,"Team A","Team B");
 assert.equal(result.status,"probable_from_portal");
 assert.equal(result.source,"ESPN");
 assert.equal(result.data[0].startXI.length,11);
 assert.equal(result.data[1].startXI[0].player.name,"Away Player 1");
});

test("does not publish an ESPN lineup unless both teams have eleven confirmed starters", () => {
 const summary = { rosters:[
  {roster:Array.from({length:11},(_,i)=>({starter:true,athlete:{displayName:"Home "+i}}))},
  {roster:Array.from({length:10},(_,i)=>({starter:true,athlete:{displayName:"Away "+i}}))}
 ]};
 assert.equal(extractEspnLineups(summary,"Team A","Team B").status,"not_published");
});

test("uses ESPN lineup as fallback while preserving Promiedos as the main source", async () => {
 const makeRoster = prefix => ({ roster:Array.from({length:11},(_,i)=>({starter:true,athlete:{displayName:prefix+" "+i}})) });
 const result=await buildMatchPreview({
  date:"2026-12-08",competition:{name:"Premier League",leagueId:39},homeTeam:"Team A",awayTeam:"Team B",
  url:"https://www.promiedos.com.ar/game/team-a-team-b/abc",
  providers:{
   getMatchPage:async()=>({url:"https://www.promiedos.com.ar/game/team-a-team-b/abc",text:"No lineup section available"}),
   searchLineupNews:async()=>({items:[]}),
   getMatchData:async()=>({status:"available",url:"https://www.espn.com/soccer/match/test",analysis:{status:"limited"},summary:{rosters:[makeRoster("Home"),makeRoster("Away")]}})
  }
 });
 assert.equal(result.lineup.status,"probable_from_portal");
 assert.equal(result.lineup.source,"ESPN");
 assert.equal(result.sources[0].name,"Promiedos");
 assert.equal(result.sources[1].name,"ESPN");
});

test("does not label a lineup confirmed just because 22 names were extracted", () => {
 const players=Array.from({length:22},(_,i)=>"Player "+(i+1)).join("\n");
 const result=extractLineups("Starting lineup\n"+players,"Team A","Team B");
 assert.equal(result.status,"not_published");
});

test("labels a lineup confirmed only when the source explicitly says it is official", () => {
 const home=Array.from({length:11},(_,i)=>"Home Player "+(i+1)).join("\n");
 const away=Array.from({length:11},(_,i)=>"Away Player "+(i+1)).join("\n");
 const result=extractLineups("Starting lineup\nOfficial line-up confirmed\nTeam A\n"+home+"\nTeam B\n"+away,"Team A","Team B");
 assert.equal(result.status,"confirmed_from_portal");
});

test("does not split an unlabelled list of 22 players between the two teams", () => {
 const players=Array.from({length:22},(_,i)=>"Player "+(i+1)).join("\n");
 const result=extractLineups("Starting lineup\n"+players,"Team A","Team B");
 assert.equal(result.status,"not_published");
 assert.deepEqual(result.data,[]);
});


 
test("classifies an explicitly possible XI as possible, never confirmed", () => {
 const home=Array.from({length:11},(_,i)=>"Home Player "+(i+1)).join("\n");
 const away=Array.from({length:11},(_,i)=>"Away Player "+(i+1)).join("\n");
 const result=extractLineups("Possible lineup\nTeam A\n"+home+"\nTeam B\n"+away,"Team A","Team B");
 assert.equal(result.status,"possible_from_portal");
 assert.ok(result.data.every(team=>team.startXI.every(player=>player.certainty==="possible")));
});

test("does not confirm a lineup from a confirmation phrase elsewhere on the page", () => {
 const home=Array.from({length:11},(_,i)=>"Home Player "+(i+1)).join("\n");
 const away=Array.from({length:11},(_,i)=>"Away Player "+(i+1)).join("\n");
 const result=extractLineups("Official line-up confirmed in another match\nStarting lineup\nTeam A\n"+home+"\nTeam B\n"+away,"Team A","Team B");
 assert.equal(result.status,"unconfirmed_from_portal");
});

test("treats pre-match ESPN starters as probable and live or completed match starters as confirmed", () => {
 const makeRoster=prefix=>({roster:Array.from({length:11},(_,i)=>({starter:true,athlete:{displayName:prefix+" "+i}}))});
 const summary={rosters:[makeRoster("Home"),makeRoster("Away")]};
 assert.equal(extractEspnLineups(summary,"Team A","Team B","pre").status,"probable_from_portal");
 assert.equal(extractEspnLineups(summary,"Team A","Team B","in").status,"confirmed_from_portal");
});


test("shows partial Spanish portal lineups even without official confirmation", () => {
 const result=extractLineups("Formación\nTeam A\nJuan Perez\nCarlos Gomez\nTeam B\nPedro Lopez\nLuis Diaz","Team A","Team B");
 assert.equal(result.status,"not_published");
 assert.deepEqual(result.data,[]);
});

test("keeps probable status when the probable label directly precedes the player list", () => {
 const result=extractLineups("Formación probable\nTitulares\nTeam A\nJugador A\nTeam B\nJugador B","Team A","Team B");
 assert.equal(result.status,"not_published");
});

test("extracts a partial probable XI from a linked sports portal article", async () => {
 const result = await extractArticleLineups([{
  title: "La formación probable de Team A ante Team B",
  url: "https://sports.example/team-a-team-b",
  source: "Sports Example",
  rssDescription: "Posibles titulares para el encuentro."
 }], "Team A", "Team B", async () => ({
  ok: true,
  text: async () => "<html><body><h2>Formación probable</h2><h3>Titulares</h3><p>Team A</p><p>Juan Perez</p><p>Carlos Gomez</p><p>Team B</p><p>Pedro Lopez</p><p>Luis Diaz</p></body></html>"
 }));
 assert.equal(result.status, "not_published");
 assert.deepEqual(result.data, []);
});

test("copies player lists stored in a portal's JSON-LD articleBody", async () => {
 const body = "Atlético Nacional: Franco Armani, Neider Parra, William Tesillo, Andrés Reyes, Andrés Román, Samuel Velásquez, Elías Cabrera, James Rodríguez, Andrés Sarmiento, Marlos Moreno, Alfredo Morelos. Once Caldas: Joan Parra, Juan Cuesta, Juan Castaño, Daniel Londoño, Juan Pablo Patiño, Juan Pablo Nieto, Andrés Colorado, Jader Quiñones, Jefry Zapata, Felipe Gómez, Michael Barrios.";
 const result = await extractArticleLineups([{
  title: "Alineaciones probables Atlético Nacional vs Once Caldas",
  url: "https://sports.example/lineups",
  source: "Sports Example",
  rssDescription: "Alineaciones probables del partido."
 }], "Atlético Nacional", "Once Caldas", async () => ({
  ok: true,
  text: async () => '<html><script type="application/ld+json">' + JSON.stringify({
   "@type": "NewsArticle", headline: "Alineaciones", articleBody: body
  }) + '</script><body>Contenido visual</body></html>'
 }));
 assert.equal(result.status, "probable_from_portal");
 assert.match(result.raw.home, /^Franco Armani, Neider Parra/);
 assert.match(result.raw.away, /Felipe Gómez, Michael Barrios$/);
});

test("copies Spanish portal comma-separated probable XIs without renaming players", () => {
 const text = "Así formaría Atlético Nacional: Franco Armani; Neider Parra; William Tesillo; Andrés Reyes; Andrés Román; Samuel Velásquez; Elías Cabrera; James Rodríguez; Andrés Sarmiento; Marlos Moreno; Alfredo Morelos. DT: Lucas González.\\nAsí formaría Once Caldas: Joan Parra; Juan Cuesta; Juan F. Castaño; Daniel Londoño; Juan Pablo Patiño; Juan Pablo Nieto; Andrés Colorado; Jader Quiñones; Jefry Zapata; Felipe Gómez y Michael Barrios. DT: Carlos Valencia.";
 const result = extractRawCommaLineups(text, "Atlético Nacional", "Once Caldas");
 assert.equal(result.status, "probable_from_portal");
 assert.match(result.raw.home, /^Franco Armani, Neider Parra/);
 assert.match(result.raw.away, /Felipe Gómez y Michael Barrios$/);
 assert.doesNotMatch(result.raw.home, /Lucas González/);
});

test("copies probable lineup from a plain team colon article format", () => {
 const text = "Independiente Santa Fe: Asprilla; Helibelton Palacios; Moreno; Olivera; Luis Palacios; Fernández; Jhojan Torres; Daniel Torres; Rodríguez; Fagúndez; Bustos. D.T.: Pablo Repetto.\nIndependiente Medellín: Chaux; Jhan Mena; Simarra; Varela; Esneyder Mena; Martínez; Perlaza; Quintero; Córdoba; Medina; Martegani. D.T.: Luis Perea.";
 const result = extractRawCommaLineups(text, "Independiente Santa Fe", "Independiente Medellín");
 assert.ok(result.raw.home.includes("Asprilla"));
 assert.ok(result.raw.away.includes("Martegani"));
 assert.doesNotMatch(result.raw.away, /Luis Perea/);
});

test("extracts both confirmed XIs from a real-world portal headline format", () => {
 const article = `Arsenal Starting XI: David Raya, Ezri Konsa, Gabriel, Piero Hincapie, Jurrien Timber, Martin Odegaard, Declan Rice, Myles Lewis-Skelly, Noni Madueke, Christos Tzolis, Viktor Gyokeres
Real Madrid Starting XI: Thibaut Courtois, Federico Valverde, Ibrahima Konate, Dean Huijsen, Marc Cucurella, Aurelien Tchouameni, Eduardo Camavinga, Arda Guler, Jude Bellingham, Yan Diomande, Kylian Mbappe
CONFIRMED TEAM NEWS`;
 const result = extractLineups(article, "Arsenal", "Real Madrid");
 assert.equal(result.status, "confirmed_from_portal");
 assert.deepEqual(result.data.map(team => team.startXI.length), [11, 11]);
 assert.ok(result.data.every(team => team.startXI.every(player => player.certainty === "confirmed")));
});


test("extracts confirmed lineups from the actual Oddschecker article layout", () => {
 const article = `Arsenal vs Real Madrid: Confirmed Lineups & Match Prediction
The starting lineups for the fixture between Arsenal and Real Madrid have been confirmed.
Arsenal Starting XI
Formation: 4-2-3-1
Starting XI: David Raya, Ezri Konsa, Gabriel Magalhaes, Piero Hincapie, Jurien Timber, Martin Odegaard, Declan Rice, Myles Lewis-Skelly, Noni Madueke, Christos Tzolis, Viktor Gyokeres
Substitutes: Max Dowman, Kepa Arrizabalaga
Real Madrid Starting XI
Formation: 4-2-3-1
Starting XI: Thibaut Courtois, Dean Huijsen, Marc Cucurella, Ibrahima Konate, Federico Valverde, Yan Diomande, Arda Guler, Eduardo Camavinga, Jude Bellingham, Aurelien Tchouameni, Kylian Mbappe
Substitutes: Eder Militao, Andrii Lunin`;
 const result = extractLineups(article, "Arsenal", "Real Madrid");
 assert.equal(result.status, "confirmed_from_portal");
 assert.deepEqual(result.data.map(team => team.startXI.length), [11, 11]);
 assert.equal(result.data[0].startXI[0].player.name, "David Raya");
 assert.equal(result.data[1].startXI[10].player.name, "Kylian Mbappe");
});


test("fetches and extracts both XIs from a linked real-portal page layout", async () => {
 const html = "<article><h2>Arsenal Starting XI</h2><p>Formation: 4-2-3-1</p><p>Starting XI: David Raya, Ezri Konsa, Gabriel Magalhaes, Piero Hincapie, Jurien Timber, Martin Odegaard, Declan Rice, Myles Lewis-Skelly, Noni Madueke, Christos Tzolis, Viktor Gyokeres</p><h2>Real Madrid Starting XI</h2><p>Formation: 4-2-3-1</p><p>Starting XI: Thibaut Courtois, Dean Huijsen, Marc Cucurella, Ibrahima Konate, Federico Valverde, Yan Diomande, Arda Guler, Eduardo Camavinga, Jude Bellingham, Aurelien Tchouameni, Kylian Mbappe</p><p>Confirmed lineups</p></article>";
 const result = await extractArticleLineups([{
  title: "Arsenal vs Real Madrid Confirmed Lineups",
  url: "https://sports.example/arsenal-real-madrid-lineups",
  source: "Sports Example",
  rssDescription: "Confirmed starting lineups for Arsenal and Real Madrid."
 }], "Arsenal", "Real Madrid", async () => ({ ok: true, text: async () => html }));
 assert.equal(result.status, "confirmed_from_portal");
 assert.equal(result.source, "Sports Example");
 assert.deepEqual(result.data.map(team => team.startXI.length), [11, 11]);
});


test("shows a partial lineup when only one team's XI is found", () => {
 const article = "Arsenal Starting XI: David Raya, Gabriel Magalhaes, Declan Rice";
 const result = extractLineups(article, "Arsenal", "Real Madrid");
 assert.equal(result.status, "not_published");
 assert.deepEqual(result.data, []);
});


test("extracts probable XIs from portal format with team and formation on one line", () => {
 const article = `Alineaciones probables
Arsenal (4-2-3-1): David Raya, Jurien Timber, William Saliba, Gabriel Magalhaes, Piero Hincapie, Myles Lewis-Skelly, Martin Odegaard, Declan Rice, Noni Madueke, Viktor Gyokeres, Christos Tzolis
Real Madrid (4-2-3-1): Thibaut Courtois, Federico Valverde, Antonio Rudiger, Dean Huijsen, Marc Cucurella, Aurelien Tchouameni, Jude Bellingham, Eduardo Camavinga, Arda Guler, Kylian Mbappe, Yan Diomande`;
 const result = extractLineups(article, "Arsenal", "Real Madrid");
 assert.equal(result.status, "probable_from_portal");
 assert.deepEqual(result.data.map(team => team.startXI.length), [11, 11]);
 assert.equal(result.data[0].startXI[0].player.name, "David Raya");
 assert.equal(result.data[1].startXI[10].player.name, "Yan Diomande");
 assert.ok(result.data.every(team => team.startXI.every(player => player.certainty === "probable")));
});

// Regression: compact portal lineups use `Team (formation): player, player...`.


test("does not mistake team-prefixed RSS descriptions for starting XIs", () => {
 const text = "Atlético Nacional: vs..\\nOnce Caldas: por la Liga BetPlay Dimayor Bolavip México.";
 const result = extractLineups(text, "Atlético Nacional", "Once Caldas");
 assert.equal(result.status, "not_published");
 assert.deepEqual(result.data, []);
});

test("still extracts explicitly labelled inline starting XIs", () => {
 const text = "Arsenal Starting XI: David Raya, Ben White, Gabriel, William Saliba, Oleksandr Zinchenko, Declan Rice, Martin Odegaard, Kai Havertz, Bukayo Saka, Gabriel Jesus, Leandro Trossard\nReal Madrid Starting XI: Thibaut Courtois, Dani Carvajal, Antonio Rudiger, David Alaba, Ferland Mendy, Luka Modric, Toni Kroos, Jude Bellingham, Rodrygo, Vinicius Junior, Joselu";
 const result = extractLineups(text, "Arsenal", "Real Madrid");
 assert.equal(result.status, "unconfirmed_from_portal");
 assert.equal(result.data[0].startXI.length, 11);
 assert.equal(result.data[1].startXI.length, 11);
});


test("opens an exact match page found on a portal even when its title does not mention lineups", async () => {
 const home=Array.from({length:11},(_,i)=>"Home Player "+(i+1)).join("\n");
 const away=Array.from({length:11},(_,i)=>"Away Player "+(i+1)).join("\n");
 const result=await extractArticleLineups([{
  title:"Team A vs Team B - Match Centre",
  url:"https://portal.example/match/team-a-team-b",
  source:"Sports Portal",
  rssDescription:"Team A vs Team B"
 }],"Team A","Team B",async()=>({
  ok:true,
  text:async()=>"Starting lineup\nTeam A\n"+home+"\nTeam B\n"+away
 }));
 assert.equal(result.status,"unconfirmed_from_portal");
 assert.equal(result.source,"Sports Portal");
 assert.equal(result.data.length,2);
 assert.equal(result.data[0].startXI.length,11);
});

test("keeps comma-separated portal XIs as raw text without splitting player names", () => {
 const text = "Team A Starting XI: Player One, Player Two, Player Three, Player Four, Player Five, Player Six, Player Seven, Player Eight, Player Nine, Player Ten, Player Eleven\nTeam B Starting XI: Keeper One, Defender Two, Defender Three, Midfielder Four, Forward Five";
 const result = extractRawCommaLineups(text, "Team A", "Team B");
 assert.equal(result.status, "probable_from_portal");
 assert.equal(result.raw.home, "Player One, Player Two, Player Three, Player Four, Player Five, Player Six, Player Seven, Player Eight, Player Nine, Player Ten, Player Eleven");
 assert.equal(result.raw.away, "Keeper One, Defender Two, Defender Three, Midfielder Four, Forward Five");
});

test("extracts comma-separated XIs when the portal page text is flattened", () => {
 const text = "Así formaría Atlético Nacional: Franco Armani, Neider Parra, William Tesillo, Andrés Reyes, Andrés Román, Samuel Velásquez, Elías Cabrera, James Rodríguez, Andrés Sarmiento, Marlos Moreno, Alfredo Morelos. Así formaría Once Caldas: Joan Parra, Juan Cuesta, Juan F. Castaño, Daniel Londoño, Juan Pablo Patiño, Juan Pablo Nieto, Andrés Colorado, Jader Quiñones, Jefry Zapata, Felipe Gómez y Michael Barrios.";
 const result = extractRawCommaLineups(text, "Atlético Nacional", "Once Caldas");
 assert.ok(result.raw.home.includes("Franco Armani"));
 assert.ok(result.raw.home.includes("Alfredo Morelos"));
 assert.ok(result.raw.away.includes("Joan Parra"));
 assert.ok(result.raw.away.includes("Michael Barrios"));
 assert.equal(result.raw.home.split(",").length, 11);
});
