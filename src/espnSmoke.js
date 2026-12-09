const { getDailyFixtures } = require("./providers/promiedos");
function dateTomorrow() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map(x => [x.type, x.value]));
  const d = new Date(v.year + "-" + v.month + "-" + v.day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function key(value) { return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function same(a,b) { const x=key(a),y=key(b); return x===y || (x.length>4 && y.length>4 && (x.includes(y)||y.includes(x))); }
async function json(url) {
  const response = await fetch(url, { headers: { "User-Agent":"Mozilla/5.0", "Accept":"application/json, text/plain, */*", "Referer":"https://www.espn.com/" }, signal:AbortSignal.timeout(12000) });
  const body = await response.text();
  if (!response.ok) throw new Error("HTTP " + response.status + " " + body.slice(0,160));
  return JSON.parse(body);
}
(async()=>{
 const date=process.env.MATCH_DATE||dateTomorrow();
 try {
  const fixtures=(await getDailyFixtures({date})).data;
  const data=await json("https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard?dates="+date.replace(/-/g,""));
  const candidates=fixtures.filter(x=>x.competition.name==="UEFA Champions League");
  for(const f of candidates.slice(0,5)){
   const e=(data.events||[]).find(ev=>{
    const c=ev.competitions?.[0]?.competitors||[];
    const h=c.find(x=>x.homeAway==="home")?.team?.displayName;
    const a=c.find(x=>x.homeAway==="away")?.team?.displayName;
    return same(h,f.homeTeam)&&same(a,f.awayTeam);
   });
   if(!e)continue;
   console.log("ESPN_MATCH="+f.homeTeam+" vs "+f.awayTeam+" | event="+e.id);
   const summary=await json("https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/summary?event="+e.id);
   console.log("ESPN_LAST_FIVE="+JSON.stringify((summary.lastFiveGames||[]).map(t=>({
    team:t.team?.displayName,
    events:(t.events||[]).map(x=>({date:x.gameDate,score:x.score,homeTeamId:x.homeTeamId,awayTeamId:x.awayTeamId,homeTeamScore:x.homeTeamScore,awayTeamScore:x.awayTeamScore,result:x.gameResult,opponent:x.opponent?.displayName,competition:x.competitionName}))
   }))));
   const groups=summary.standings?.groups||[];
   const entries=groups.flatMap(g=>g.standings?.entries||[]);
   const names=[f.homeTeam,f.awayTeam];
   for(const name of names){
    const entry=entries.find(x=>same(x.team,name));
    if(entry)console.log("ESPN_STANDING="+JSON.stringify({team:entry.team,stats:(entry.stats||[]).map(s=>({name:s.name,value:s.value,displayValue:s.displayValue}))}));
   }
   console.log("ESPN_BOX_SCORE="+JSON.stringify(summary.boxscore||{}).slice(0,900));
   break;
  }
 }catch(err){console.log("ESPN_SMOKE_UNAVAILABLE="+err.message);}
})();
