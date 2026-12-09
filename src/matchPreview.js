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
 const searchNews=providers.searchLineupNews||searchLineupNews;
 const analyzeArticles=providers.analyzeNewsArticles||analyzeNewsArticles;

 // Una sola vía de datos: portales deportivos gratuitos. Groq se limita a extraer hechos de hasta 3 notas.
 let portalNews={items:[],source:"Portales deportivos gratuitos",error:null};
 try {
  portalNews=await searchNews(competition,homeTeam,awayTeam,{limit:8});
 } catch(error) {
  portalNews={items:[],source:"Portales deportivos gratuitos",error:error.message};
 }
 let aiArticles=[];
 if(portalNews.items?.length){
  try { aiArticles=await analyzeArticles(portalNews.items,{limit:3}); }
  catch(error) {
   // Groq is optional: a failure here must never stop the daily publication.
   aiArticles=portalNews.items.slice(0,3).map(article=>({...article,analysisStatus:"analysis_failed",claims:[],analysisError:error.message}));
  }
 }
 const newsLineups=portalLineups(aiArticles,homeTeam,awayTeam);
 const newsAbsences=portalAbsences(aiArticles,homeTeam,awayTeam);
 const portalAnalysis=buildPortalMatchAnalysis(aiArticles,homeTeam,awayTeam);
 const analysis=portalAnalysis||{status:"unavailable",note:"Los portales consultados no aportaron hechos verificables suficientes para elaborar una lectura responsable."};
 analysis.research={facts:collectResearchFacts(aiArticles),note:"El análisis se construye con información de portales deportivos gratuitos; no depende de estadísticas de una API."};

 return {
  match:{fixtureId,homeTeam,awayTeam},analysis,
  lineup:{status:newsLineups.length?"probable_from_portals":"unavailable",source:newsLineups.length?"Portales deportivos (estimación)":null,data:newsLineups},
  injuries:{status:newsAbsences.length?"reported_by_portals":"unavailable",source:newsAbsences.length?"Portales deportivos":null,data:newsAbsences},
  portalArticles:portalNews.items||[],analyzedPortalArticles:aiArticles,
  aiAnalysisStatus:aiArticles.some(x=>x.analysisStatus==="analyzed")?"completed":(process.env.GROQ_API_KEY?"unavailable":"not_configured"),
  portalSource:portalNews.source,portalError:portalNews.error,
  warning:"Los portales deportivos son la fuente principal. Las versiones periodísticas se etiquetan como probables o posibles; no se presentan como confirmación oficial."
 };
}
module.exports={buildMatchPreview,collectResearchFacts,portalLineups,portalAbsences};
