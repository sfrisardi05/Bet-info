const { getDailyFixtures } = require("./providers/promiedos");
const LEAGUES = [["UEFA Champions League", "uefa.champions"], ["Premier League", "eng.1"], ["LaLiga", "esp.1"], ["Serie A", "ita.1"], ["Bundesliga", "ger.1"], ["Liga Profesional", "arg.1"]];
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
  console.log("ESPN_DATE="+date+" | PROMIEDOS="+fixtures.length);
  let detailed=false;
  for(const [label,slug] of LEAGUES){
   try{
    const data=await json("https://site.api.espn.com/apis/site/v2/sports/soccer/"+slug+"/scoreboard?dates="+date.replace(/-/g,""));
    const events=data.events||[];
    console.log("ESPN_LEAGUE="+label+" | EVENTS="+events.length);
    for(const f of fixtures.filter(x=>x.competition.name===label).slice(0,5)){
     const e=events.find(ev=>{
      const c=ev.competitions?.[0]?.competitors||[];
      const h=c.find(x=>x.homeAway==="home")?.team?.displayName;
      const a=c.find(x=>x.homeAway==="away")?.team?.displayName;
      return same(h,f.homeTeam)&&same(a,f.awayTeam);
     });
     console.log("ESPN_MATCH="+(e?"found":"not_found")+" | "+f.homeTeam+" vs "+f.awayTeam+(e?" | event="+e.id:""));
     if(e && !detailed){
      detailed=true;
      try{
       const summary=await json("https://site.api.espn.com/apis/site/v2/sports/soccer/"+slug+"/summary?event="+e.id);
       console.log("ESPN_SUMMARY_KEYS="+Object.keys(summary).join(","));
       for(const section of ["rosters","lastFiveGames","standings","seasonseries","boxscore"]){
        const value=summary[section];
        console.log("ESPN_"+section.toUpperCase()+"_TYPE="+(Array.isArray(value)?"array":typeof value)+" | keys="+(value&&typeof value==="object"?Object.keys(value).join(","):""));
        console.log("ESPN_"+section.toUpperCase()+"_SAMPLE="+JSON.stringify(value||null).slice(0,1800));
       }
      }catch(err){console.log("ESPN_SUMMARY_ERROR="+err.message);}
     }
    }
   }catch(err){console.log("ESPN_LEAGUE_ERROR="+label+" | "+err.message);}
  }
 }catch(err){console.log("ESPN_SMOKE_UNAVAILABLE="+err.message);}
})();
