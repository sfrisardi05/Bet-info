const { getStatus } = require("./providers/apiFootball");

async function main() {
  try {
    const result = await getStatus();
    const status = Array.isArray(result.data) ? (result.data[0] ?? {}) : (result.data ?? {});
    console.log("Conexión con API-Football: OK");
    console.log(JSON.stringify({
      subscription: status.subscription ?? null,
      requests: status.requests ?? null
    }, null, 2));
  } catch (error) {
    console.error("No se pudo validar la conexión con API-Football.");
    console.error(error.message);
    process.exitCode = 1;
  }
}

main();
