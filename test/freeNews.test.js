const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRss } = require("../src/providers/freeNews");

test("RSS parser extracts article title, link, publication date and source", () => {
  const xml = `<?xml version="1.0"?>
  <rss><channel><item>
    <title><![CDATA[Equipo A prepara su posible formación]]></title>
    <link>https://medio.example/noticia</link>
    <pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate>
    <source url="https://medio.example">Medio Ejemplo</source>
  </item></channel></rss>`;

  const items = parseRss(xml, 5);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Equipo A prepara su posible formación");
  assert.equal(items[0].url, "https://medio.example/noticia");
  assert.equal(items[0].source, "Medio Ejemplo");
  assert.equal(items[0].publishedAt, "Tue, 08 Dec 2026 10:00:00 GMT");
});

test("RSS parser ignores incomplete items and respects the requested limit", () => {
  const xml = `<rss><channel>
    <item><title>Nota 1</title><link>https://medio.example/1</link></item>
    <item><title>Nota sin enlace</title></item>
    <item><title>Nota 2</title><link>https://medio.example/2</link></item>
  </channel></rss>`;
  const items = parseRss(xml, 1);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Nota 1");
});
