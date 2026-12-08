function finished(x){return ["FT","AET","PEN"].includes(x?.fixture?.status?.short)}
function recentForm(fixtures,id){
 const games=(Array.isArray(fixtures)?fixtures:[]).filter(x=>finished(x)&&Number.isFinite(x.goals?.home)&&Number.isFinite(x.goals?.away)).sort((a,b)=>String(b.fixture?.date||"").localeCompare(String(a.fixture?.date||""))).slice(0,5);
 let gf=0,ga=0,w=0,d=0,l=0,form=[];
 for(const x of games){const ih=x.teams?.home?.id===id,s=ih?x.goals.home:x.goals.away,c=ih?x.goals.away:x.goals.home;gf+=s;ga+=c;if(s>c){w++;form.push("G")}else if(s===c){d++;form.push("E")}else{l++;form.push("P")}}
 return {matches:games.length,form:form.reverse().join(" · "),goalsFor:games.length?+(gf/games.length).toFixed(2):null,goalsAgainst:games.length?+(ga/games.length).toFixed(2):null,wins:w,draws:d,losses:l};
}
function summarizeHeadToHead(fixtures,homeId,awayId){
 const games=(Array.isArray(fixtures)?fixtures:[]).filter(x=>finished(x)&&Number.isFinite(x.goals?.home)&&Number.isFinite(x.goals?.away)&&[x.teams?.home?.id,x.teams?.away?.id].includes(homeId)&&[x.teams?.home?.id,x.teams?.away?.id].includes(awayId)).sort((a,b)=>String(b.fixture?.date||"").localeCompare(String(a.fixture?.date||""))).slice(0,5);
 let hw=0,d=0,aw=0,hg=0,ag=0;for(const x of games){const ih=x.teams.home.id===homeId,s=ih?x.goals.home:x.goals.away,c=ih?x.goals.away:x.goals.home;hg+=s;ag+=c;if(s>c)hw++;else if(s===c)d++;else aw++}
 return {matches:games.length,homeWins:hw,draws:d,awayWins:aw,homeGoals:games.length?+(hg/games.length).toFixed(2):null,awayGoals:games.length?+(ag/games.length).toFixed(2):null};
}
function standingFor(groups,id){
 for(const group of Array.isArray(groups)?groups:[]){const r=(Array.isArray(group)?group:[]).find(x=>x.team?.id===id);if(r){const p=r.all?.played||0;return {position:r.rank??null,points:r.points??null,goalDifference:r.goalsDiff??null,played:p,wins:r.all?.win??null,draws:r.all?.draw??null,losses:r.all?.lose??null,goalsForPerMatch:p?+(r.all.goals.for/p).toFixed(2):null,goalsAgainstPerMatch:p?+(r.all.goals.against/p).toFixed(2):null}}}return null;
}
function poisson(l,k){let p=Math.exp(-l);for(let i=1;i<=k;i++)p*=l/i;return p}
function buildMatchAnalysis(homeFixtures,awayFixtures,homeId,awayId,ctx={}){
 const home=recentForm(homeFixtures,homeId),away=recentForm(awayFixtures,awayId),h2h=summarizeHeadToHead(ctx.headToHead,homeId,awayId),hs=standingFor(ctx.standings,homeId),as=standingFor(ctx.standings,awayId);
 const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 const ha=[home.goalsFor,hs?.goalsForPerMatch,h2h.matches?h2h.homeGoals:null].filter(Number.isFinite),ad=[away.goalsAgainst,as?.goalsAgainstPerMatch].filter(Number.isFinite),aa=[away.goalsFor,as?.goalsForPerMatch,h2h.matches?h2h.awayGoals:null].filter(Number.isFinite),hd=[home.goalsAgainst,hs?.goalsAgainstPerMatch].filter(Number.isFinite);
 const hx=avg([...ha,...ad]),ax=avg([...aa,...hd]);
 if(hx===null||ax===null)return {status:"limited",method:"Lectura contextual sin estimación estadística.",confidence:"muy baja",homeRecent:home,awayRecent:away,headToHead:h2h,homeStanding:hs,awayStanding:as,scenario:"La localía puede darle al equipo local un pequeño impulso, pero con los datos estadísticos actuales no hay base suficiente para afirmar que alguno llega mejor ni para inclinar el resultado. Es un partido para seguir de cerca las alineaciones y las bajas antes de sacar conclusiones.",factors:["Ventaja de localía: factor posible, no garantía.","Forma reciente, tabla e historial directo: no disponibles o insuficientes."],limitations:["No se publican porcentajes ni marcador probable porque faltan datos verificables.","La lectura puede actualizarse cuando haya alineaciones y estadísticas fiables."],note:"Análisis limitado y prudente: no equivale a un pronóstico ni recomienda una apuesta."};
 const eh=Math.min(4,Math.max(.2,hx*1.08)),ea=Math.min(4,Math.max(.2,ax)),hp=Array.from({length:8},(_,i)=>poisson(eh,i)),ap=Array.from({length:8},(_,i)=>poisson(ea,i));
 let h=0,d=0,a=0,o=0,b=0;for(let i=0;i<8;i++)for(let j=0;j<8;j++){const p=hp[i]*ap[j];if(i>j)h+=p;else if(i===j)d+=p;else a+=p;if(i+j>2)o+=p;if(i&&j)b+=p}
 const round=v=>Math.round(v*100),scores=[];for(let i=0;i<=6;i++)for(let j=0;j<=6;j++)scores.push({score:i+"-"+j,probability:hp[i]*ap[j]});scores.sort((x,y)=>y.probability-x.probability);
 const sources=[home.matches&&away.matches?"forma reciente":null,hs&&as?"tabla de posiciones":null,h2h.matches?"historial directo":null].filter(Boolean);
 return {status:"estimated",method:"Modelo combinado de forma reciente, tabla e historial directo, con ajuste de localía.",confidence:sources.length===3?"media":sources.length===2?"baja-media":"baja",sources,homeRecent:home,awayRecent:away,homeStanding:hs,awayStanding:as,headToHead:h2h,expectedGoals:{home:+eh.toFixed(2),away:+ea.toFixed(2)},outcomes:[{label:"Victoria local",probability:round(h)},{label:"Empate",probability:round(d)},{label:"Victoria visitante",probability:round(a)}],over25:round(o),bothTeamsToScore:round(b),likelyScores:scores.slice(0,3).map(x=>({score:x.score,probability:round(x.probability)})),note:"Estimación orientativa, no garantía. La confianza baja si faltan fuentes o hay pocas observaciones; no incorpora cuotas ni todas las variables del partido."};
}
module.exports={summarizeRecentFixtures:recentForm,summarizeHeadToHead,findStanding:standingFor,buildMatchAnalysis};