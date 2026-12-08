const { classifyFact } = require("./verification/verifyFact");

const now = new Date("2026-12-08T12:00:00Z");
const source = (sourceName, sourceType, value) => ({
  sourceName,
  sourceType,
  value,
  url: "https://example.com/" + sourceName.toLowerCase().replaceAll(" ", "-"),
  publishedAt: "2026-12-08T09:00:00Z",
  checkedAt: "2026-12-08T10:00:00Z"
});

const examples = [
  {
    claim: "Disponibilidad del jugador",
    apiValue: "Disponible",
    evidence: [source("Club oficial", "club", "Disponible")]
  },
  {
    claim: "Posible titularidad",
    apiValue: "Titular",
    evidence: [
      source("Medio A", "established_media", "Titular"),
      source("Medio B", "specialist_media", "Titular")
    ]
  },
  {
    claim: "Estado físico",
    apiValue: "Disponible",
    evidence: [
      source("Medio A", "established_media", "Disponible"),
      source("Medio B", "specialist_media", "Lesionado")
    ]
  }
];

for (const example of examples) {
  const result = classifyFact({ ...example, now });
  console.log(result.status.toUpperCase(), "-", result.claim);
  console.log(result.reason);
}
