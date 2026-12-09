const test = require("node:test");
const assert = require("node:assert/strict");
const { readArticle, extractClaims, cleanHtml, isAllowedHost } = require("../src/ai/analyzeArticles");

test("HTML cleaner removes scripts and extracts readable text", () => {
  const text = cleanHtml("<html><script>bad()</script><p>El delantero está disponible.</p></html>");
  assert.match(text, /El delantero está disponible/);
  assert.doesNotMatch(text, /bad/);
});
test("article reader accepts configured portals and rejects unknown domains", async () => {
  const article = { title: "Noticia", url: "https://www.espn.com/futbol/noticia" };
  const html = "<p>" + "Información deportiva relevante. ".repeat(12) + "</p>";
  const result = await readArticle(article, async () => ({ ok: true, status: 200, text: async () => html }));
  assert.equal(result.readError, null);
  assert.ok(result.articleText.length > 180);
  const rejected = await readArticle({ ...article, url: "https://example.com/noticia" }, async () => { throw new Error("No debería hacer fetch"); });
  assert.match(rejected.readError, /dominio/);
  assert.equal(isAllowedHost("sub.ole.com.ar"), true);
  assert.equal(isAllowedHost("fakeole.com.ar"), false);
});
test("reader falls back to the RSS snippet when Google News cannot open the publisher URL", async () => {
  const result = await readArticle({ title: "Posible formación", url: "https://news.google.com/rss/articles/test",
    rssDescription: "<a>El entrenador probó variantes y el delantero sería titular.</a>" }, async () => {
    throw new Error("fetch failed");
  });
  assert.equal(result.articleTextSource, "google_news_rss_snippet");
  assert.match(result.articleText, /delantero sería titular/);
});
test("extractor does not call any service when Groq key is missing", async () => {
  const result = await extractClaims({ title: "Noticia", url: "https://www.espn.com/futbol/noticia" },
    { apiKey: "", fetchImpl: async () => { throw new Error("No debería hacer fetch"); } });
  assert.equal(result.analysisStatus, "not_configured");
  assert.deepEqual(result.claims, []);
});
test("extractor reads article and returns structured source-backed claims", async () => {
  let calls = 0;
  const article = { title: "El equipo prepara el partido", source: "ESPN", publishedAt: "2026-12-08T10:00:00Z", url: "https://www.espn.com/futbol/noticia" };
  const fetchImpl = async url => {
    calls += 1;
    if (String(url).includes("api.groq.com")) return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify({ claims: [{
      player: "Jugador Ejemplo", claimType: "starter", saysStarter: true, summary: "El medio lo ubica como posible titular.", evidenceQuote: "podría ser titular"
    }] }) } }] }) };
    return { ok: true, status: 200, text: async () => "<p>" + "El equipo prepara el encuentro y el entrenador analiza variantes. ".repeat(8) + "</p>" };
  };
  const result = await extractClaims(article, { apiKey: "test-key", fetchImpl });
  assert.equal(calls, 2);
  assert.equal(result.analysisStatus, "analyzed");
  assert.equal(result.claims[0].player, "Jugador Ejemplo");
  assert.equal(result.evidenceSource.name, "ESPN");
});
