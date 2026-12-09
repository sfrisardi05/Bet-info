const test = require("node:test");
const assert = require("node:assert/strict");
const { buildQueries, parseSearchRss, independentSources, searchMatchEvidence } = require("../src/providers/webSearch");

test("searches several evidence categories without restricting results to named portals", () => {
  const queries = buildQueries({ name: "Premier League" }, "Arsenal", "Chelsea");
  assert.deepEqual(queries.map(item => item.category), ["lineups", "absences", "recent_form", "standings_h2h"]);
  assert.match(queries[0].query, /Arsenal/);
  assert.match(queries[0].query, /Chelsea/);
  assert.doesNotMatch(queries[0].query, /site:tycsports|site:espn|site:ole/i);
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
