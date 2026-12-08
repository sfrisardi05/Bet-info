const apiFootball=require("./providers/apiFootball");
const {searchLineupNews}=require("./providers/freeNews");
const {analyzeNewsArticles}=require("./ai/analyzeArticles");
const {buildMatchAnalysis}=require("./analysis/matchAnalysis");
function collectResearchFacts(articles){
 const grouped=new Map(),single=[];
 const allowed=["recent_result","standings","head_to_head","home_away"];
 for(const article of articles||[]){
  if(article.analysisStatus!=="analyzed")continue;
  let domain="";try{domain=new URL(article.evidenceSource?.url||article.articleUrl||article.url).hostname.replace(/^www\\./,"");}catch{}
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
async function buildMatchPreview({fixtureId,competition,homeTeam,awayTeam,homeTeamId,awayTeamId,leagueId,season,providers={}}){
 const getLineups=providers.getLineups||apiFootball.getLineups,getInjuries=providers.getInjuries||apiFootball.getInjuries,getRecentFixtures=providers.getRecentFixtures||apiFootball.getRecentFixtures,getHeadToHead=providers.getHeadToHead||apiFootball.getHeadToHead,getStandings=providers.getStandings||apiFootball.getStandings,searchNews=providers.searchLineupNews||searchLineupNews,analyzeArticles=providers.analyzeNewsArticles||analyzeNewsArticles,recentAvailable=Boolean(homeTeamId&&awayTeamId);
 const [lr,ir,hr,ar,hh,sr]=await Promise.allSettled([getLineups({fixture:fixtureId}),getInjuries({fixture:fixtureId}),recentAvailable?getRecentFixtures({team:homeTeamId,last:5}):Promise.resolve({data:[]}),recentAvailable?getRecentFixtures({team:awayTeamId,last:5}):Promise.resolve({data:[]}),recentAvailable?getHeadToHead({home:homeTeamId,away:awayTeamId,last:5}):Promise.resolve({data:[]}),leagueId&&season?getStandings({league:leagueId,season}):Promise.resolve({data:[]})]);
 const lineups=lr.status==="fulfilled"?lr.value.data:[],injuries=ir.status==="fulfilled"?ir.value.data:[],homeRecent=hr.status==="fulfilled"?hr.value.data:[],awayRecent=ar.status==="fulfilled"?ar.value.data:[],h2h=hh.status==="fulfilled"?hh.value.data:[],standingsResponse=sr.status==="fulfilled"?sr.value.data:[],standings=standingsResponse[0]?.league?.standings||[];
 const analysis=recentAvailable?buildMatchAnalysis(homeRecent,awayRecent,homeTeamId,awayTeamId,{headToHead:h2h,standings}):{status:"unavailable",note:"No se recibieron los IDs de ambos equipos."};
 for(const [key,result] of [["homeError",hr],["awayError",ar],["headToHeadError",hh],["standingsError",sr]])if(result.status==="rejected")analysis[key]=result.reason.message;
 const portalNews=await searchNews(competition,homeTeam,awayTeam,{limit:12}),aiArticles=portalNews.items?.length?await analyzeArticles(portalNews.items,{limit:6}):[];\n analysis.research={facts:collectResearchFacts(aiArticles),note:"Los hechos periodísticos se usan como contexto; solo se consideran contrastados cuando coinciden en dos o más dominios independientes."};
 return {match:{fixtureId,homeTeam,awayTeam},analysis,lineup:{status:lineups?.length?"available_from_api":"not_confirmed_by_api",source:lineups?.length?"API-Football":null,data:lineups||[],apiError:lr.status==="rejected"?lr.reason.message:null},injuries:{status:injuries?.length?"available_from_api":"not_reported_by_api",source:injuries?.length?"API-Football":null,data:injuries||[],apiError:ir.status==="rejected"?ir.reason.message:null},portalArticles:portalNews.items||[],analyzedPortalArticles:aiArticles,aiAnalysisStatus:aiArticles.some(x=>x.analysisStatus==="analyzed")?"completed":(process.env.GROQ_API_KEY?"unavailable":"not_configured"),portalSource:portalNews.source,portalError:portalNews.error,warning:"Los artículos de portales son pistas para investigar. No confirman por sí solos titulares ni lesiones; cada dato debe verificarse y etiquetarse antes de publicarse."};
}
module.exports={buildMatchPreview};