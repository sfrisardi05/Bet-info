const STATUS = Object.freeze({
  CONFIRMED: "confirmed",
  PROBABLE: "probable",
  IN_DOUBT: "in_doubt",
  NOT_VERIFIED: "not_verified"
});

const OFFICIAL_TYPES = new Set(["club", "league", "federation", "competition"]);
const TRUSTED_MEDIA_TYPES = new Set(["established_media", "specialist_media"]);
const DEFAULT_FRESHNESS_HOURS = 72;

function ageHours(date, now) {
  const parsed = Date.parse(date || "");
  if (!Number.isFinite(parsed)) return Infinity;
  return Math.max(0, (now.getTime() - parsed) / 3600000);
}

/**
 * Pure verification logic. Source adapters must collect evidence separately.
 * Evidence shape: { value, sourceType, sourceName, url, publishedAt, checkedAt }.
 * This function does not browse the web and cannot independently certify a source.
 */
function classifyFact({
  claim,
  apiValue,
  evidence = [],
  now = new Date(),
  freshnessHours = DEFAULT_FRESHNESS_HOURS
}) {
  const usable = evidence.filter(item =>
    item &&
    typeof item.value === "string" &&
    item.value.trim() &&
    typeof item.sourceType === "string" &&
    typeof item.sourceName === "string" &&
    item.sourceName.trim() &&
    typeof item.url === "string" &&
    /^https?:\/\//i.test(item.url) &&
    Number.isFinite(Date.parse(item.checkedAt || ""))
  );

  const fresh = usable.filter(item =>
    ageHours(item.publishedAt || item.checkedAt, now) <= freshnessHours
  );

  if (fresh.length === 0) {
    return {
      claim,
      status: STATUS.NOT_VERIFIED,
      reason: usable.length
        ? "La evidencia disponible está desactualizada."
        : "No hay evidencia verificable suficiente.",
      evidence: usable
    };
  }

  const reliable = fresh.filter(item =>
    OFFICIAL_TYPES.has(item.sourceType) ||
    TRUSTED_MEDIA_TYPES.has(item.sourceType)
  );

  if (apiValue === undefined || apiValue === null || String(apiValue).trim() === "") {
    return {
      claim,
      status: STATUS.NOT_VERIFIED,
      reason: "No hay un dato inicial para contrastar.",
      evidence: fresh
    };
  }

  const normalize = value => String(value).trim().toLocaleLowerCase("es");
  const expected = normalize(apiValue);
  const matching = reliable.filter(item => normalize(item.value) === expected);
  const conflicting = reliable.filter(item => normalize(item.value) !== expected);

  if (matching.length && conflicting.length) {
    return {
      claim,
      status: STATUS.IN_DOUBT,
      reason: "Hay fuentes confiables que se contradicen; no se puede confirmar el dato.",
      evidence: fresh
    };
  }

  if (matching.some(item => OFFICIAL_TYPES.has(item.sourceType))) {
    return {
      claim,
      status: STATUS.CONFIRMED,
      reason: "Una fuente oficial actual respalda el dato de la API y no se detectó contradicción confiable.",
      evidence: fresh
    };
  }

  const independentMatches = new Set(matching.map(item => item.sourceName));
  if (independentMatches.size >= 2) {
    return {
      claim,
      status: STATUS.PROBABLE,
      reason: "Dos fuentes periodísticas independientes coinciden; falta confirmación oficial.",
      evidence: fresh
    };
  }

  if (matching.length) {
    return {
      claim,
      status: STATUS.NOT_VERIFIED,
      reason: "Hay una coincidencia secundaria, pero no alcanza para confirmar el dato.",
      evidence: fresh
    };
  }

  if (conflicting.length) {
    return {
      claim,
      status: STATUS.IN_DOUBT,
      reason: "Las fuentes confiables contradicen el dato inicial de la API.",
      evidence: fresh
    };
  }

  return {
    claim,
    status: STATUS.NOT_VERIFIED,
    reason: "No hay fuentes confiables suficientes para contrastar el dato.",
    evidence: fresh
  };
}

module.exports = { STATUS, classifyFact };
