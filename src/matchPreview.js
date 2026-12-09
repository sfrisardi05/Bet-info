const apiFootball=require("./providers/apiFootball");
const {searchLineupNews}=require("./providers/freeNews");
const {analyzeNewsArticles}=require("./ai/analyzeArticles");
const {buildMatchAnalysis}=require("./analysis/matchAnalysis");
const {classifyLineupPlayer}=require("./lineups/classifyPlayer");

function collectResearchFacts(articles){
 const grouped=new Map(),single=[];
 const allowed=["recent_result","standings","head_to_head","home_away"];
 for(const article of articles||[]){
  if(article.analysisStatus!=="analyzed")continue;
  let domain="";try{domain=new URL(article.evidenceSource?.url||article.articleUrl||article.url).hostname.replace(/^www\./,"");}catch{}
  for(const claim of article.claims||[]){
   if(!allowed.includes(claim.claimType)||!claim.summary||!claim.evidenceQuote)continue;
   const team=String(claim.team||"").trim(),factKey=String(claim.factKey||"").trim(),value=String(claim.value||"").trim();
   if(factKey&&value){
    const key=[claim.claimType,team.toLowerCase(),factKey.toLowerCase(),value.toLowerCase()].join("|");
    if(!grouped.has(key))grouped.set(key,{team,claimType:claim.claimType,summary:claim.summary,evidenceQuote:claim.evidenceQuote,domains:new Set(),sources:new Set()});
    const item=grouped.get(key);if(domain)item.domains.add(domain);if(article.evidenceSource?.name)item.sources.add(article.evidenceSource.name);
   }else single.push({team,claimType:claim.claimType,summary:claim.summary,evidenceQuote:claim.evidenceQuote,domains:domain?[domain]:[],sources:article.evidenceSource?.name?[article.evidenceSource.name]:[]});
  }
 }
 const facts=[...Array.from(grouped.values()).map(x=>({...x,domains:[...x.domains],sources:[...x.sources]})),...single];
 return facts.map(x=>({team:x.team||null,category:x.claimType,summary:x.summary,evidenceQuote:x.evidenceQuote,sourceCount:x.domains.length,sources:x.sources,verification:x.domains.length>=2?"corroborated":"single_source"}));
}

function buildPortalMatchAnalysis(articles,homeTeam,awayTeam){
 const facts=collectResearchFacts(articles).filter(x=>["recent_result","standings","head_to_head","home_away"].includes(x.category));
 if(!facts.length)return null;
 const home=facts.filter(x=>x.team?.toLowerCase()===homeTeam.toLowerCase());
 const away=facts.filter(x=>x.team?.toLowerCase()===awayTeam.toLowerCase());
 const neutral=facts.filter(x=>!x.team);
 const describe=(name,items)=>items.length?name+": "+items.map(x=>x.summary).join(" "):name+": los portales consultados no aportaron datos concretos suficientes.";
 const factors=facts.map(x=>x.summary+(x.verification==="corroborated"?" (coincide en "+x.sourceCount+" medios independientes).":" (dato publicado por un solo medio; tomar con cautela)."));
 const corroborated=facts.filter(x=>x.verification==="corroborated").length;
 const categories=new Set(facts.map(x=>x.category));
 const confidence=facts.length>=4&&corroborated>=2?"media":facts.length>=2&&corroborated>=1?"baja-media":"baja";
 let scenario="La lectura principal se construye con información periodística de actualidad, contrastada entre portales cuando hay más de una fuente. ";
 scenario+=describe(homeTeam,home)+" "+describe(awayTeam,away);
 if(neutral.length)scenario+=" Como contexto del cruce: "+neutral.map(x=>x.summary).join(" ");
 if(categories.has("recent_result"))scenario+=" La forma y los resultados recientes son la referencia más útil para estimar el momento de cada equipo.";
 if(categories.has("standings"))scenario+=" La posición en la tabla aporta contexto sobre la campaña, aunque no determina por sí sola el partido.";
 if(categories.has("head_to_head"))scenario+=" Los antecedentes directos se consideran un factor secundario: no garantizan que se repita la tendencia.";
 scenario+=" El escenario debe ajustarse según las alineaciones definitivas y las bajas confirmadas.";
 const sources=[...new Set(facts.flatMap(x=>x.sources||[]))];
 return {status:"portal_based",method:"Análisis contextual basado primero en hechos extraídos de portales deportivos gratuitos. La API, cuando aporta datos, queda como complemento y no reemplaza la lectura periodística.",confidence,scenario,factors,sources,portalFacts:facts.length,corroboratedFacts:corroborated,note:"Guía orientativa basada en información periodística disponible; no es una predicción exacta ni una recomendación de apuesta."};
}

function portalLineups(articles,homeTeam,awayTeam){
 const teams=[homeTeam,awayTeam].filter(Boolean);
 const players=new Map();
 for(const article of articles||[]){
  if(article.analysisStatus!=="analyzed")continue;
  for(const claim of article.claims||[]){
   if(!["starter","formation"].includes(claim.claimType)||!claim.player||claim.saysStarter!==true)continue;
   const team=teams.find(name=>name.toLowerCase()===String(claim.team||"").toLowerCase());
   if(!team)continue;
   const key=team.toLowerCase()+"|"+claim.player.toLowerCase();
   if(!players.has(key))players.set(key,{team,player:claim.player,evidence:[]});
   players.get(key).evidence.push({
    sourceName:article.evidenceSource?.name||article.source||"Medio deportivo",
    url:article.evidenceSource?.url||article.articleUrl||article.url,
    publishedAt:article.evidenceSource?.publishedAt||article.publishedAt,
    sourceType:"established_media",
    saysStarter:true
   });
  }
 }
 const byTeam=new Map();
 for(const item of players.values()){
  const classified=classifyLineupPlayer({player:{name:item.player},evidence:item.evidence});
  if(!["probable","possible"].includes(classified.status))continue;
  if(!byTeam.has(item.team))byTeam.set(item.team,[]);
  byTeam.get(item.team).push({...classified.player,certainty:classified.status,evidence:classified.evidence.map(x=>({source:x.sourceName,url:x.url}))});
 }
 return teams.filter(team=>byTeam.has(team)).map(team=>({
  team:{name:team},
  formation:null,
  startXI:byTeam.get(team).map(player=>({player:{...player,name:player.name}})),
  substitutes:[]
 }));
}

function portalAbsences(articles,homeTeam,awayTeam){
 const teams=[homeTeam,awayTeam].filter(Boolean),seen=new Set(),items=[];
 for(const article of articles||[]){
  if(article.analysisStatus!=="analyzed")continue;
  for(const claim of article.claims||[]){
   if(!["absence","injury","suspension"].includes(claim.claimType)||!claim.player||!claim.summary)continue;
   const team=teams.find(name=>name.toLowerCase()===String(claim.team||"").toLowerCase());
   if(!team)continue;
   const key=team.toLowerCase()+"|"+claim.player.toLowerCase()+"|"+claim.claimType;
   if(seen.has(key))continue;
   seen.add(key);
   items.push({team:{name:team},player:{name:claim.player,reason:claim.summary},certainty:"reported_by_media",source:article.evidenceSource?.name||article.source||"Medio deportivo",url:article.evidenceSource?.url||article.articleUrl||article.url});
  }
 }
 return items;
}

async function buildMatchPreview({fixtureId,competition,homeTeam,awayTeam,homeTeamId,awayTeamId,leagueId,season,providers={}}){
 const getLineups=providers.getLineups||apiFootball.getLineups,getInjuries=providers.getInjuries||apiFootball.getInjuries,getRecentFixtures=providers.getRecentFixtures||apiFootball.getRecentFixtures,getHeadToHead=providers.getHeadToHead||apiFootball.getHeadToHead,getStandings=providers.getStandings||apiFootball.getStandings,searchNews=providers.searchLineupNews||searchLineupNews,analyzeArticles=providers.analyzeNewsArticles||analyzeNewsArticles,recentAvailable=Boolean(homeTeamId&&awayTeamId);

 // Los portales se consultan primero para titulares y bajas; la API complementa o confirma.
 const portalNews=await searchNews(competition,homeTeam,awayTeam,{limit:12});
 const aiArticles=portalNews.items?.length?await analyzeArticles(portalNews.items,{limit:6}):[];
 const newsLineups=portalLineups(aiArticles,homeTeam,awayTeam);
 const newsAbsences=portalAbsences(aiArticles,homeTeam,awayTeam);

 const [lr,ir,hr,ar,hh,sr]=await Promise.allSettled([
  getLineups({fixture:fixtureId}),getInjuries({fixture:fixtureId}),
  recentAvailable?getRecentFixtures({team:homeTeamId,last:5}):Promise.resolve({data:[]}),
  recentAvailable?getRecentFixtures({team:awayTeamId,last:5}):Promise.resolve({data:[]}),
  recentAvailable?getHeadToHead({home:homeTeamId,away:awayTeamId,last:5}):Promise.resolve({data:[]}),
  leagueId&&season?getStandings({league:leagueId,season}):Promise.resolve({data:[]})
 ]);
 const apiLineups=lr.status==="fulfilled"?lr.value.data:[],apiInjuries=ir.status==="fulfilled"?ir.value.data:[];
 const lineups=apiLineups.length?apiLineups:newsLineups;
 const injuries=apiInjuries.length?apiInjuries:newsAbsences;
 const homeRecent=hr.status==="fulfilled"?hr.value.data:[],awayRecent=ar.status==="fulfilled"?ar.value.data:[],h2h=hh.status==="fulfilled"?hh.value.data:[],standingsResponse=sr.status==="fulfilled"?sr.value.data:[],standings=standingsResponse[0]?.league?.standings||[];
 const apiAnalysis=recentAvailable?buildMatchAnalysis(homeRecent,awayRecent,homeTeamId,awayTeamId,{headToHead:h2h,standings}):{status:"unavailable",note:"No se recibieron los IDs de ambos equipos."};
 for(const [key,result] of [["homeError",hr],["awayError",ar],["headToHeadError",hh],["standingsError",sr]])if(result.status==="rejected")apiAnalysis[key]=result.reason.message;
 const portalAnalysis=buildPortalMatchAnalysis(aiArticles,homeTeam,awayTeam);
 const analysis=portalAnalysis?{...portalAnalysis,statisticalSupplement:apiAnalysis.status==="estimated"?{homeRecent:apiAnalysis.homeRecent,awayRecent:apiAnalysis.awayRecent,homeStanding:apiAnalysis.homeStanding,awayStanding:apiAnalysis.awayStanding,headToHead:apiAnalysis.headToHead}:null}:apiAnalysis;
 analysis.research={facts:collectResearchFacts(aiArticles),note:"La información de portales es la base del análisis; las estadísticas de API se usan solo como complemento."};
 const lineupSource=apiLineups.length?"API-Football (confirmación)":newsLineups.length?"Portales deportivos (estimación) ":null;
 const injurySource=apiInjuries.length?"API-Football":newsAbsences.length?"Portales deportivos":null;
 return {
  match:{fixtureId,homeTeam,awayTeam},analysis,
  lineup:{status:apiLineups.length?"available_from_api":newsLineups.length?"probable_from_portals":"unavailable",source:lineupSource,data:lineups||[],apiError:lr.status==="rejected"?lr.reason.message:null},
  injuries:{status:apiInjuries.length?"available_from_api":newsAbsences.length?"reported_by_portals":"unavailable",source:injurySource,data:injuries||[],apiError:ir.status==="rejected"?ir.reason.message:null},
  portalArticles:portalNews.items||[],analyzedPortalArticles:aiArticles,
  aiAnalysisStatus:aiArticles.some(x=>x.analysisStatus==="analyzed")?"completed":(process.env.GROQ_API_KEY?"unavailable":"not_configured"),
  portalSource:portalNews.source,portalError:portalNews.error,
  warning:"Los portales son la primera fuente para la actualidad del partido. Las versiones periodísticas se etiquetan como probables o posibles; la confirmación oficial prevalece cuando está disponible."
 };
}
module.exports={buildMatchPreview,collectResearchFacts,portalLineups,portalAbsences};
