const test = require("node:test");
const assert = require("node:assert/strict");
const { buildQueries, parseSearchRss, independentSources, searchMatchEvidence, articleUrl, searchLineupNews } = require("../src/providers/webSearch");

test("searches several evidence categories without restricting results to named portals", () => {
  const queries = buildQueries({ name: "Premier League" }, "Arsenal", "Chelsea");
  assert.deepEqual(queries.map(item => item.category), ["lineups", "lineups", "lineups", "lineups", "lineups", "lineups", "absences", "recent_form", "standings_h2h"]);
  assert.ok(queries.slice(0, 6).every(item => /Arsenal/.test(item.query) && /Chelsea/.test(item.query)));
  assert.match(queries[0].query, /match center|centro de partido/i);
  assert.ok(queries[0].query.includes("site:promiedos.com.ar/game"));
  assert.match(queries[0].query, /site:espn.com/);
  assert.match(queries[0].query, /site:sofascore.com/);
  assert.match(queries[1].query, /formación probable|alineación probable|starting XI/i);
  assert.match(queries[2].query, /site:espn.com/);
  assert.match(queries[2].query, /site:tycsports.com/);
});

test("parses RSS publisher, URL, date and search engine", () => {
  const xml = `<rss><channel><item>
    <title><![CDATA[Arsenal confirma su once]]></title>
    <link>https://news.example/arsenal-xi</link>
    <description><![CDATA[El club publicó los titulares.]]></description>
    <pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate>
    <source url="https://www.arsenal.com">Arsenal FC</source>
  </item></channel></rss>`;
  const items = parseSearchRss(xml, "Google News", 5);
  assert.equal(items.length, 1);
  assert.equal(items[0].source, "Arsenal FC");
  assert.equal(items[0].domain, "arsenal.com");
  assert.equal(items[0].engine, "Google News");
});

test("counts independent publishers rather than search engines", () => {
  const items = [
    { domain: "club.com", source: "Club", engine: "Google News" },
    { domain: "club.com", source: "Club", engine: "Bing News" },
    { domain: "news.com", source: "News", engine: "Google News" }
  ];
  assert.deepEqual(independentSources(items), ["club.com", "news.com"]);
});

test("queries both search engines and combines unique results", async () => {
  const fetchImpl = async url => ({
    ok: true,
    text: async () => `<rss><channel><item><title>${url.hostname} noticia</title><link>https://${url.hostname}/item</link><source url="https://publisher.example">Publisher</source></item></channel></rss>`
  });
  const result = await searchMatchEvidence({ name: "Liga" }, "Equipo A", "Equipo B", {
    fetchImpl, engines: ["Google News", "Bing News"], limit: 10
  });
  assert.equal(result.engines.length, 2);
  assert.equal(result.items.length, 2);
  assert.equal(result.sourceCount, 1);
});

test("parses Bing namespaced source and unwraps the real article URL", () => {
 const xml = `<rss><channel><item>
 <title>Team A official XI</title>
 <link>https://www.bing.com/news/apiclick.aspx?ref=abc&amp;url=https%3A%2F%2Fclub.example%2Flineup</link>
 <News:Source>Club News</News:Source>
 <pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate>
 </item></channel></rss>`;
 const items=parseSearchRss(xml,"Bing News",5);
 assert.equal(items.length,1);
 assert.equal(items[0].url,"https://club.example/lineup");
 assert.equal(items[0].source,"Club News");
 assert.equal(articleUrl("https://example.com/story"),"https://example.com/story");
});

test("lineup search only queries lineup-related results", async () => {
 const seen=[];
 const fetchImpl=async url=>{
  seen.push(new URL(url).searchParams.get("q"));
  return {ok:true,text:async()=>"<rss><channel></channel></rss>"};
 };
 await searchLineupNews({name:"League"},"Team A","Team B",{fetchImpl});
 assert.equal(seen.length,12);
 assert.ok(seen.every(query=>/alineaciones|lineup|titulares|starting XI|formación probable|site:espn.com|site:promiedos.com.ar|match center|versus/i.test(query)));
 assert.ok(seen.some(query=>/site:365scores.com/.test(query)));
 assert.ok(seen.some(query=>/site:ole.com.ar/.test(query)));
});
