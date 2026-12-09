const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMatchPreview, extractPreview, extractLineups, extractAbsences } = require("../src/matchPreview");

test("extracts a match-specific preview from the portal page", () => {
 const text = "Arsenal vs Real Madrid preview\nArsenal are 7th in the table with 11 points. Real Madrid have won three of their last five. The last meetings averaged 2.0 goals.\nMatch information";
 const preview = extractPreview(text, "Arsenal", "Real Madrid");
 assert.match(preview, /Arsenal are 7th/);
 assert.match(preview, /Real Madrid have won/);
});

test("keeps probable lineup status when the portal says lineups are not announced", () => {
 const players = Array.from({length:22},(_,i)=>"Player "+(i+1)).join("\n");
 const text = "Line-ups not announced yet\nProbable Lineup\nStarting lineup\n"+players+"\nRelated Matches";
 const result = extractLineups(text,"Team A","Team B");
 assert.equal(result.status,"probable_from_portal");
 assert.equal(result.data.length,2);
 assert.equal(result.data[0].startXI.length,11);
 assert.equal(result.data[1].startXI[0].player.name,"Player 12");
});

test("does not publish an incomplete lineup", () => {
 const result=extractLineups("Starting lineup\nPlayer 1\nPlayer 2","Team A","Team B");
 assert.equal(result.status,"unavailable");
 assert.deepEqual(result.data,[]);
});

test("extracts portal-reported absences", () => {
 const result=extractAbsences("Missing Players\nRodrygo Injured: Cruciate Ligament Injury\nStarting lineup\nPlayer A","Team A","Team B");
 assert.equal(result.length,1);
 assert.equal(result[0].player.name,"Rodrygo");
 assert.match(result[0].player.reason,/Cruciate Ligament/);
});

test("builds a preview from the match portal without API or AI providers", async () => {
 const result=await buildMatchPreview({
  competition:{name:"Champions League",leagueId:2},homeTeam:"Team A",awayTeam:"Team B",url:"https://www.rotascore.com/en/match/team-a-team-b/abc",
  providers:{
   getMatchPage:async()=>({url:"https://www.rotascore.com/en/match/team-a-team-b/abc",text:"Team A vs Team B preview\nTeam A are top of the table. Team B have lost two of their last five.\nMatch information\nMissing Players\nNo missing players in the lineups."}),
   searchLineupNews:async()=>({items:[{title:"Team news",url:"https://news.example/a",source:"Sports Desk",rssDescription:"Coach says the striker is doubtful."}]})
  }
 });
 assert.equal(result.analysis.status,"portal_based");
 assert.match(result.analysis.scenario,/Team A are top/);
 assert.equal(result.injuries.status,"unavailable");
 assert.equal(result.sources.length,2);
 assert.equal(result.aiAnalysisStatus,undefined);
});
