const { classifyFact } = require("./verification/verifyFact");

const result = classifyFact({
  apiValue: "Titular probable",
  evidence: [
    {
      value: "Titular probable",
      sourceType: "media",
      sourceName: "Portal deportivo de ejemplo",
      url: "https://example.com/previa",
      checkedAt: new Date().toISOString()
    }
  ]
});

console.log(JSON.stringify(result, null, 2));
