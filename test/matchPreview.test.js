const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMatchPreview } = require("../src/matchPreview");
const emptyApi = { getLineups: async () => ({data:[]}), getInjuries: async () => ({data:[]}), searchLineupNews: async () => ({items:[],source:"Portales"}) };

test("portals are searched before API and API data confirms when available", async () => {
 const order=[];
 const result=await buildMatchPreview({fixtureId:123,competition:{leagueId:39},homeTeam:"Team A",awayTeam:"Team B",providers:{
  searchLineupNews:async()=>{order.push("portals");return {items:[],source:"Portales"};},
  getLineups:async()=>{order.push("api");return {data:[{team:"Team A",startXI:[]}]};},
  getInjuries:async()=>({data:[{player:"Player A"}]})
 }});
 assert.equal(order[0],"portals");assert.equal(result.lineup.status,"available_from_api");assert.equal(result.injuries.status,"available_from_api");
});

test("uses portal claims for probable lineups and reported absences", async () => {
 const result=await buildMatchPreview({fixtureId:456,competition:{leagueId:39},homeTeam:"Team A",awayTeam:"Team B",providers:{
  ...emptyApi,
  searchLineupNews:async()=>({items:[{title:"Posible equipo",url:"https://medio.example/nota"}]}),
  analyzeNewsArticles:async()=>[1,2].map(n=>({analysisStatus:"analyzed",evidenceSource:{name:"Medio "+n,url:"https://medio"+n+".example/nota",publishedAt:new Date().toISOString()},claims:[
   {player:"Jugador A",team:"Team A",claimType:"starter",saysStarter:true,summary:"Sería titular"},
   {player:"Jugador B",team:"Team B",claimType:"injury",summary:"Está lesionado"}
  ]}))
 }});
 assert.equal(result.lineup.status,"probable_from_portals");assert.equal(result.lineup.data[0].startXI[0].player.certainty,"probable");
 assert.equal(result.injuries.status,"reported_by_portals");assert.equal(result.injuries.data[0].player.name,"Jugador B");
});

test("does not invent lineup data without evidence", async () => {
 const result=await buildMatchPreview({fixtureId:789,competition:{leagueId:39},homeTeam:"Team A",awayTeam:"Team B",providers:{...emptyApi,getLineups:async()=>{throw new Error("API unavailable");}}});
 assert.equal(result.lineup.status,"unavailable");assert.equal(result.lineup.apiError,"API unavailable");assert.deepEqual(result.lineup.data,[]);
});

test("sends portal articles to AI analyzer", async () => {
 let received=[];
 const result=await buildMatchPreview({fixtureId:321,competition:{leagueId:39},homeTeam:"Team A",awayTeam:"Team B",providers:{
  ...emptyApi,searchLineupNews:async()=>({items:[{title:"Posible equipo",url:"https://www.espn.com/noticia"}]}),
  analyzeNewsArticles:async articles=>{received=articles;return [{analysisStatus:"analyzed",claims:[{player:"Jugador A",claimType:"starter"}]}];}
 }});
 assert.equal(received.length,1);assert.equal(result.aiAnalysisStatus,"completed");
});

test("requests recent overall team form without restricting it to cup competition", async () => {
 const calls=[];
 const result=await buildMatchPreview({fixtureId:654,competition:{leagueId:2},homeTeam:"Team A",awayTeam:"Team B",homeTeamId:10,awayTeamId:20,leagueId:2,season:2026,providers:{
  ...emptyApi,getRecentFixtures:async args=>{calls.push(args);return {data:[]};},
  getHeadToHead:async args=>{calls.push({h2h:args});return {data:[]};},
  getStandings:async args=>{calls.push({standings:args});return {data:[]};}
 }});
 assert.equal(calls.length,4);assert.deepEqual(calls[0],{team:10,last:5});assert.deepEqual(calls[1],{team:20,last:5});
 assert.deepEqual(calls[2],{h2h:{home:10,away:20,last:5}});assert.deepEqual(calls[3],{standings:{league:2,season:2026}});
 assert.equal(result.analysis.status,"limited");
});
