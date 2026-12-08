# Prueba de partidos próximos

Ejecutar con `npm run fixtures:upcoming`.

El comando consulta una ventana de siete días desde la fecha local de Argentina para las cuatro competiciones configuradas en `src/competitions.js`. Cada consulta consume una solicitud de API-Football.

Los identificadores de liga y la temporada deben validarse contra la cobertura disponible en la cuenta. Si una competición no devuelve partidos, eso no demuestra por sí solo que no haya encuentros: puede deberse a cobertura, calendario o temporada.
