const { plain } = require("./providers/promiedos");
(async () => {
  try {
    const response = await fetch("https://www.promiedos.com.ar/calendario", {
      headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "es-AR,es;q=0.9" },
      signal: AbortSignal.timeout(20000)
    });
    console.log("PROMIEDOS_HTTP=" + response.status);
    const html = await response.text();
    const re = /<a\\b[^>]*href=["'][^"']*\\/game\\/[^"']+["'][^>]*>[\\s\\S]*?<\\/a>/gi;
    const anchors = [...html.matchAll(re)];
    console.log("PROMIEDOS_GAME_ANCHORS=" + anchors.length);
    const first = anchors[0];
    if (first) {
      console.log("PROMIEDOS_FIRST_ANCHOR_CONTEXT=" + html.slice(Math.max(0, first.index - 1800), first.index + 450).replace(/\\s+/g, " ").slice(-2200));
    }
    const headings = [...html.matchAll(/<(h[1-6]|strong|b)[^>]*>([\\s\\S]*?)<\\/\\1>/gi)];
    console.log("PROMIEDOS_RECENT_HEADINGS=" + headings.slice(-20).map(x => x[1] + ":" + plain(x[2])).join(" | "));
  } catch (error) {
    console.log("PROMIEDOS_STRUCTURE_ERROR=" + error.message);
  }
})();
