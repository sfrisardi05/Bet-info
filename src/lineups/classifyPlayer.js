const OFFICIAL_TYPES = new Set(["club", "league", "federation", "competition"]);
const MEDIA_TYPES = new Set(["established_media", "specialist_media"]);
const MAX_AGE_HOURS = 48;

function classifyLineupPlayer({ player, evidence = [], now = new Date() }) {
  const usable = evidence.filter(item => {
    if (!item || typeof item.sourceName !== "string" || !item.sourceName.trim()) return false;
    if (typeof item.url !== "string" || !/^https?:\\/\\//i.test(item.url)) return false;
    if (typeof item.saysStarter !== "boolean") return false;
    if (!OFFICIAL_TYPES.has(item.sourceType) && !MEDIA_TYPES.has(item.sourceType)) return false;
    const date = Date.parse(item.publishedAt || item.checkedAt || "");
    if (!Number.isFinite(date)) return false;
    const ageHours = (now.getTime() - date) / 3600000;
    return ageHours >= -2 && ageHours <= MAX_AGE_HOURS;
  });

  const officialStarter = usable.find(item =>
    OFFICIAL_TYPES.has(item.sourceType) && item.saysStarter
  );
  if (officialStarter) {
    return { player, status: "confirmed", reason: "Incluido en una publicación oficial.", evidence: usable };
  }

  const officialNonStarter = usable.find(item =>
    OFFICIAL_TYPES.has(item.sourceType) && !item.saysStarter
  );
  if (officialNonStarter) {
    return { player, status: "not_in_starting_xi", reason: "Una fuente oficial indica que no integra el once inicial.", evidence: usable };
  }

  const media = usable.filter(item => MEDIA_TYPES.has(item.sourceType));
  const saysStarter = media.filter(item => item.saysStarter);
  const saysNotStarter = media.filter(item => !item.saysStarter);

  if (saysStarter.length && saysNotStarter.length) {
    return { player, status: "in_doubt", reason: "Hay versiones periodísticas contradictorias.", evidence: usable };
  }

  const independentSources = new Set(saysStarter.map(item => item.sourceName));
  if (independentSources.size >= 2) {
    return { player, status: "probable", reason: "Dos o más medios independientes lo ubican como titular; falta confirmación oficial.", evidence: usable };
  }

  if (independentSources.size === 1) {
    return { player, status: "possible", reason: "Un medio lo menciona como posible titular; no está confirmado.", evidence: usable };
  }

  return {
    player,
    status: "not_enough_info",
    reason: usable.length
      ? "Las fuentes consultadas no alcanzan para ubicarlo como titular."
      : "No hay evidencia reciente y verificable; no se asigna un titular por suposición.",
    evidence: usable
  };
}

module.exports = { classifyLineupPlayer };
