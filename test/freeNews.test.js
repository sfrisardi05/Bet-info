const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRss } = require("../src/providers/freeNews");

test("RSS parser extracts article metadata and the portal summary", () => {
  const xml = `<rss><channel><item>
    <title><![CDATA[Equipo A prepara su posible formación]]></title>
    <link>https://medio.example/noticia</link>
    <description><![CDATA[El entrenador probó variantes y el delantero sería titular.]]></description>
    <pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate>
    <source url="https://medio.example">Medio Ejemplo</source>
  </item></channel></rss>`;
  const items = parseRss(xml, 5);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Equipo A prepara su posible formación");
  assert.equal(items[0].url, "https://medio.example/noticia");
  assert.equal(items[0].source, "Medio Ejemplo");
  assert.match(items[0].rssDescription, /El entrenador probó variantes/);
  assert.equal(items[0].publishedAt, "Tue, 08 Dec 2026 10:00:00 GMT");
});
test("RSS parser ignores incomplete items and respects the requested limit", () => {
  const xml = `<rss><channel><item><title>Nota 1</title><link>https://medio.example/1</link></item>
    <item><title>Nota sin enlace</title></item><item><title>Nota 2</title><link>https://medio.example/2</link></item></channel></rss>`;
  const items = parseRss(xml, 1);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Nota 1");
});
