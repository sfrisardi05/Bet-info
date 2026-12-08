const STATUS = Object.freeze({
  CONFIRMED: "confirmed",
  PROBABLE: "probable",
  DOUBTFUL: "doubtful",
  CONFLICTING: "conflicting",
  UNVERIFIED: "unverified"
});

const OFFICIAL_TYPES = new Set(["club", "league", "federation", "competition"]);

function classifyFact({ apiValue, evidence = [] }) {
  const usable = evidence.filter(item =>
    item &&
    typeof item.value === "string" &&
    item.value.trim() &&
    typeof item.sourceType === "string" &&
    typeof item.url === "string" &&
    item.url.trim()
  );

  if (!apiValue || usable.length === 0) {
    return {
      status: STATUS.UNVERIFIED,
      reason: "No hay evidencia suficiente para verificar este dato.",
      evidence: usable
    };
  }

  const normalize = value => value.trim().toLocaleLowerCase("es");
  const apiNormalized = normalize(String(apiValue));
  const matches = usable.filter(item => normalize(item.value) === apiNormalized);
  const contradictions = usable.filter(item => normalize(item.value) !== apiNormalized);
  const hasOfficialMatch = matches.some(item => OFFICIAL_TYPES.has(item.sourceType));
  const hasOfficialContradiction = contradictions.some(item => OFFICIAL_TYPES.has(item.sourceType));

  if (hasOfficialMatch && hasOfficialContradiction) {
    return {
      status: STATUS.CONFLICTING,
      reason: "Hay fuentes oficiales que se contradicen. Se necesita revisión.",
      evidence: usable
    };
  }

  if (hasOfficialMatch) {
    return {
      status: STATUS.CONFIRMED,
      reason: "Una fuente oficial respalda el dato de la API.",
      evidence: usable
    };
  }

  if (matches.length > 0 && contradictions.length > 0) {
    return {
      status: STATUS.CONFLICTING,
      reason: "Las fuentes consultadas no coinciden.",
      evidence: usable
    };
  }

  if (matches.length > 0) {
    return {
      status: STATUS.PROBABLE,
      reason: "Hay coincidencia con una fuente secundaria, pero falta confirmación oficial.",
      evidence: usable
    };
  }

  return {
    status: STATUS.DOUBTFUL,
    reason: "La evidencia consultada contradice el dato recibido de la API.",
    evidence: usable
  };
}

module.exports = { STATUS, classifyFact };
