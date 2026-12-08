const test = require("node:test");
const assert = require("node:assert/strict");
const { STATUS, classifyFact } = require("../src/verification/verifyFact");

test("sin fuentes devuelve unverified", () => {
  assert.equal(classifyFact({ apiValue: "Disponible" }).status, STATUS.UNVERIFIED);
});

test("fuente oficial coincidente confirma", () => {
  const result = classifyFact({
    apiValue: "Disponible",
    evidence: [{ value: "Disponible", sourceType: "club", url: "https://club.example/news" }]
  });
  assert.equal(result.status, STATUS.CONFIRMED);
});

test("coincidencia de medio sin fuente oficial devuelve probable", () => {
  const result = classifyFact({
    apiValue: "Titular",
    evidence: [{ value: "Titular", sourceType: "media", url: "https://media.example/news" }]
  });
  assert.equal(result.status, STATUS.PROBABLE);
});

test("fuentes contradictorias quedan marcadas", () => {
  const result = classifyFact({
    apiValue: "Disponible",
    evidence: [
      { value: "Disponible", sourceType: "club", url: "https://club.example/news" },
      { value: "Lesionado", sourceType: "media", url: "https://media.example/news" }
    ]
  });
  assert.equal(result.status, STATUS.CONFLICTING);
});

test("evidencia que contradice la API queda dudosa", () => {
  const result = classifyFact({
    apiValue: "Disponible",
    evidence: [{ value: "Lesionado", sourceType: "media", url: "https://media.example/news" }]
  });
  assert.equal(result.status, STATUS.DOUBTFUL);
});
