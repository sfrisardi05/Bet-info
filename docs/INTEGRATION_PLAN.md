# Plan de integración de fuentes

## API estructurada

El cliente inicial de API-Football está en `src/providers/apiFootball.js` y utiliza el `fetch` nativo de Node.js.

Funciones disponibles:
- `getFixtures({ date, league, season })`
- `getInjuries({ fixture })`
- `getLineups({ fixture })`

La clave se lee desde `API_FOOTBALL_KEY`. No guardar claves en el repositorio. En GitHub Actions o el entorno de despliegue deberá configurarse como secreto/variable protegida.

## Contraste web independiente

La respuesta de API-Football no se considera confirmación por sí sola. El siguiente componente a implementar será un recolector de fuentes independientes con registros que incluyan:
- nombre del medio u organismo;
- tipo de fuente;
- URL original;
- dato concreto respaldado;
- fecha de publicación;
- fecha/hora de consulta.

Prioridad: comunicados oficiales de clubes/ligas/federaciones y después medios periodísticos reconocidos. No usar scraping que incumpla términos ni copiar artículos protegidos.

## Flujo esperado

1. Consultar API-Football.
2. Identificar los hechos que requieren verificación (lesiones, sanciones, convocatorias, probables titulares).
3. Consultar fuentes web independientes y guardar sus referencias.
4. Ejecutar `classifyFact` para asignar estado.
5. Mostrar dato, estado y enlaces de evidencia en la ficha del partido.

## Limitaciones actuales

- El cliente API está implementado, pero todavía no se ha configurado una clave ni se ha realizado una llamada real.
- El recolector web todavía no está implementado.
- No hay datos reales ni pruebas de cobertura por competición.
