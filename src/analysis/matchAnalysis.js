function finished(x){return ["FT","AET","PEN"].includes(x?.fixture?.status?.short)}
function recentForm(fixtures,id){
 const games=(Array.isArray(fixtures)?fixtures:[]).filter(x=>finished(x)&&Number.isFinite(x.goals?.home)&&Number.isFinite(x.goals?.away)).sort((a,b)=>String(b.fixture?.date||"").localeCompare(String(a.fixture?.date||""))).slice(0,5);
 let gf=0,ga=0,w=0,d=0,l=0,form=[],cleanSheets=0,failedToScore=0;
 const recentGames=[];
 for(const x of games){
  const ih=x.teams?.home?.id===id,s=ih?x.goals.home:x.goals.away,c=ih?x.goals.away:x.goals.home;
  const opponent=ih?x.teams?.away?.name:x.teams?.home?.name;
  gf+=s;ga+=c;
  if(s>c){w++;form.push("G")}else if(s===c){d++;form.push("E")}else{l++;form.push("P")}
  if(c===0)cleanSheets++;if(s===0)failedToScore++;
  recentGames.push({date:x.fixture?.date||null,opponent:opponent||"Rival",venue:ih?"local":"visitante",goalsFor:s,goalsAgainst:c,result:s>c?"victoria":s===c?"empate":"derrota"});
 }
 const last=recentGames.slice(0,3),points=w*3+d;
 return {matches:games.length,form:form.reverse().join(" · "),goalsFor:games.length?+(gf/games.length).toFixed(2):null,goalsAgainst:games.length?+(ga/games.length).toFixed(2):null,wins:w,draws:d,losses:l,pointsPerGame:games.length?+(points/games.length).toFixed(2):null,cleanSheets,failedToScore,recentGames,lastThreePoints:last.reduce((sum,x)=>sum+(x.result==="victoria"?3:x.result==="empate"?1:0),0)};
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
 const ha=[home.goalsFor,hs?.goalsForPerMatch].filter(Number.isFinite),ad=[away.goalsAgainst,as?.goalsAgainstPerMatch].filter(Number.isFinite),aa=[away.goalsFor,as?.goalsForPerMatch].filter(Number.isFinite),hd=[home.goalsAgainst,hs?.goalsAgainstPerMatch].filter(Number.isFinite);
 const hx=avg([...ha,...ad]),ax=avg([...aa,...hd]);
 if(hx===null||ax===null)return {status:"limited",method:"Lectura contextual sin estimación estadística.",confidence:"muy baja",homeRecent:home,awayRecent:away,headToHead:h2h,homeStanding:hs,awayStanding:as,scenario:"No hay suficientes estadísticas verificables para comparar a los dos equipos con seriedad. La localía puede influir, pero por sí sola no alcanza para inclinar el análisis. Conviene esperar información fiable sobre forma, tabla y bajas antes de sacar una conclusión.",factors:["La muestra estadística disponible es insuficiente para comparar ataque y defensa."],limitations:["No se publican porcentajes ni marcador probable cuando faltan datos verificables."],note:"Análisis limitado y prudente; no equivale a un pronóstico ni recomienda una apuesta."};
 // Estimación basada en goles recientes y rendimiento de temporada; H2H queda como contexto y no fuerza el modelo.
 const eh=Math.min(4,Math.max(.2,hx*1.08)),ea=Math.min(4,Math.max(.2,ax)),hp=Array.from({length:8},(_,i)=>poisson(eh,i)),ap=Array.from({length:8},(_,i)=>poisson(ea,i));
 let h=0,d=0,a=0,o=0,b=0;for(let i=0;i<8;i++)for(let j=0;j<8;j++){const p=hp[i]*ap[j];if(i>j)h+=p;else if(i===j)d+=p;else a+=p;if(i+j>2)o+=p;if(i&&j)b+=p}
 const round=v=>Math.round(v*100),scores=[];for(let i=0;i<=6;i++)for(let j=0;j<=6;j++)scores.push({score:i+"-"+j,probability:hp[i]*ap[j]});scores.sort((x,y)=>y.probability-x.probability);
 const sources=[home.matches&&away.matches?"forma de los últimos partidos":null,hs&&as?"tabla de posiciones":null,h2h.matches?"historial directo":null].filter(Boolean);
 const factors=[];
 if(home.matches&&away.matches){
  if(home.pointsPerGame>away.pointsPerGame+.35)factors.push("La forma reciente favorece al local: suma más puntos por partido en la muestra analizada.");
  else if(away.pointsPerGame>home.pointsPerGame+.35)factors.push("La forma reciente favorece al visitante: llega con mejor cosecha de puntos en los últimos partidos.");
  else factors.push("La forma reciente es pareja: ninguno muestra una ventaja clara en puntos por partido.");
  if(home.goalsFor>away.goalsFor+.45)factors.push("El local viene generando más goles por encuentro; eso puede darle más peso ofensivo.");
  else if(away.goalsFor>home.goalsFor+.45)factors.push("El visitante viene convirtiendo más por partido; puede encontrar oportunidades si sostiene ese nivel.");
  if(home.goalsAgainst<away.goalsAgainst-.45)factors.push("El local está concediendo menos goles recientemente, una señal favorable para su solidez.");
  else if(away.goalsAgainst<home.goalsAgainst-.45)factors.push("El visitante está concediendo menos goles recientemente, una señal favorable para su solidez.");
 }
 if(hs&&as){
  if(hs.position<as.position)factors.push("La tabla ubica mejor al local ("+hs.position+"° contra "+as.position+"°), aunque la posición no determina por sí sola el partido.");
  else if(as.position<hs.position)factors.push("La tabla ubica mejor al visitante ("+as.position+"° contra "+hs.position+"°), aunque la posición no determina por sí sola el partido.");
  else factors.push("Los equipos aparecen muy cerca en la tabla; la diferencia de posiciones no marca una ventaja clara.");
 }
 if(h2h.matches)factors.push("El historial reciente registra "+h2h.homeWins+" triunfos del local, "+h2h.draws+" empates y "+h2h.awayWins+" del visitante en "+h2h.matches+" cruces. Es un antecedente, no una garantía de repetición.");
 factors.push("La localía está contemplada como un ajuste moderado a favor del equipo que juega en casa.");
 const diff=eh-ea,total=eh+ea;
 const formSummary=(name,x)=>{
  if(!x.matches)return name+" no tiene una muestra reciente suficiente.";
  const trend=x.lastThreePoints>=7?"llega en buena racha en sus últimos tres partidos":x.lastThreePoints<=2?"llega con resultados recientes flojos":"tuvo resultados recientes irregulares";
  const attack=x.failedToScore>=2?"y en varios encuentros le costó convertir":x.goalsFor>=1.6?"con una producción ofensiva sostenida":"con una producción ofensiva moderada";
  const defense=x.cleanSheets>=2?"Además, consiguió mantener el arco en cero en más de una ocasión.":x.goalsAgainst>=1.6?"En defensa, viene concediendo goles con frecuencia.":"Su defensa mostró cierta regularidad.";
  return name+" "+trend+", "+attack+". "+defense;
 };
 const tableSummary=hs&&as?(hs.position<as.position?"En la tabla, el local está por encima de su rival ("+hs.position+"° contra "+as.position+"°).":as.position<hs.position?"En la tabla, el visitante está mejor ubicado ("+as.position+"° contra "+hs.position+"°).":"En la tabla aparecen en posiciones similares."):"La tabla no ofrece una comparación completa para este partido.";
 let scenario=formSummary("El local",home)+" "+formSummary("El visitante",away)+" "+tableSummary;
 if(diff>.4)scenario+=" Por los números de producción y concesión de goles, la proyección se inclina hacia el local. La vía más favorable sería sostener la iniciativa y aprovechar los espacios que deje el rival; su riesgo aparece si pierde la pelota y permite transiciones.";
 else if(diff<-.4)scenario+=" La proyección estadística se inclina hacia el visitante. Puede hacer daño si logra atacar los espacios y sostener su eficacia; para el local será clave no quedar largo ni regalar pérdidas en salida.";
 else scenario+=" No aparece una ventaja estadística contundente: el desarrollo puede alternar momentos y probablemente se defina por la eficacia en las áreas, la pelota parada y los ajustes durante el partido.";
 if(total<2.25)scenario+=" El volumen de gol proyectado es bajo, por lo que un primer gol podría modificar mucho el planteo y abrir o cerrar el encuentro.";
 else if(total>2.9)scenario+=" El volumen de gol proyectado es alto: si ambos mantienen sus promedios ofensivos, puede haber ocasiones en las dos áreas, aunque la eficacia será determinante.";
 else scenario+=" La proyección de goles es intermedia; no alcanza por sí sola para anticipar un partido abierto o cerrado.";
 if(h2h.matches>=3)scenario+=" Como antecedente, los últimos cruces muestran "+h2h.homeWins+" triunfos del local, "+h2h.draws+" empates y "+h2h.awayWins+" victorias visitantes; pesa como contexto secundario, porque las plantillas y el momento actual pueden ser distintos.";
 const lineupCaveat=" La lectura debe ajustarse con las alineaciones definitivas y las bajas confirmadas.";
 return {status:"estimated",method:"Modelo orientativo de goles: combina producción y goles recibidos en los últimos cinco partidos con promedios de temporada disponibles; aplica un ajuste moderado de localía y una distribución Poisson. El historial directo se muestra como contexto, no se usa para inflar la estimación.",confidence:sources.length===3?"media":sources.length===2?"baja-media":"baja",sources,homeRecent:home,awayRecent:away,homeStanding:hs,awayStanding:as,headToHead:h2h,expectedGoals:{home:+eh.toFixed(2),away:+ea.toFixed(2)},outcomes:[{label:"Victoria local",probability:round(h)},{label:"Empate",probability:round(d)},{label:"Victoria visitante",probability:round(a)}],over25:round(o),bothTeamsToScore:round(b),likelyScores:scores.slice(0,3).map(x=>({score:x.score,probability:round(x.probability)})),scenario:scenario+lineupCaveat,factors,note:"Guía de escenarios basada en datos disponibles, no una predicción exacta ni una recomendación de apuesta. Las probabilidades son aproximaciones del modelo y no cuotas de mercado."};
}
module.exports={summarizeRecentFixtures:recentForm,summarizeHeadToHead,findStanding:standingFor,buildMatchAnalysis};
