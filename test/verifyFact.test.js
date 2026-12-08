const test = require("node:test");
const assert = require("node:assert/strict");
const { STATUS, classifyFact } = require("../src/verification/verifyFact");

const now = new Date("2026-12-08T12:00:00Z");
const source = (sourceName, sourceType, value, publishedAt = "2026-12-08T09:00:00Z") => ({
  sourceName,
  sourceType,
  value,
  url: "https://example.com/" + sourceName.toLowerCase().replaceAll(" ", "-"),
  publishedAt,
  checkedAt: "2026-12-08T10:00:00Z"
});

test("official current source confirms a matching API value", () => {
  const result = classifyFact({
    apiValue: "Disponible",
    evidence: [source("Club oficial", "club", "Disponible")],
    now
  });
  assert.equal(result.status, STATUS.CONFIRMED);
});

test("two independent media sources make a matching value probable", () => {
  const result = classifyFact({
    apiValue: "Titular",
    evidence: [
      source("Medio A", "established_media", "Titular"),
      source("Medio B", "specialist_media", "Titular")
    ],
    now
  });
  assert.equal(result.status, STATUS.PROBABLE);
});

test("one media source is not enough to confirm", () => {
  const result = classifyFact({
    apiValue: "Titular",
    evidence: [source("Medio A", "established_media", "Titular")],
    now
  });
  assert.equal(result.status, STATUS.NOT_VERIFIED);
});

test("conflicting reliable sources are marked in doubt", () => {
  const result = classifyFact({
    apiValue: "Disponible",
    evidence: [
      source("Medio A", "established_media", "Disponible"),
      source("Medio B", "specialist_media", "Lesionado")
    ],
    now
  });
  assert.equal(result.status, STATUS.IN_DOUBT);
});

test("stale evidence is not used to confirm a current fact", () => {
  const result = classifyFact({
    apiValue: "Disponible",
    evidence: [source("Club oficial", "club", "Disponible", "2026-11-01T09:00:00Z")],
    now
  });
  assert.equal(result.status, STATUS.NOT_VERIFIED);
});

test("missing evidence stays unverified", () => {
  const result = classifyFact({ apiValue: "Disponible", evidence: [], now });
  assert.equal(result.status, STATUS.NOT_VERIFIED);
});
