# Fuentes de datos: primera evaluación

Fecha de revisión: 2026-12-08.

## Candidata principal para datos estructurados: API-Football

- Plan gratuito publicado: USD 0, 100 solicitudes por día y 10 por minuto.
- La lista de endpoints del plan gratuito incluye fixtures, tablas, equipos, alineaciones, lesiones, estadísticas, jugadores y predicciones.
- La cobertura debe verificarse por competición, temporada y tipo de dato antes de depender de ella. Que un endpoint exista no garantiza que haya datos completos para cada partido.
- Es la candidata más cercana a cubrir en una sola API las cuatro competiciones del MVP y las necesidades de lesiones/alineaciones.
- Enlace: https://www.api-football.com/pricing/
- Documentación: https://www.api-football.com/documentation-v3

## Candidata complementaria: football-data.org

- El plan gratuito incluye 12 competiciones, fixtures, calendarios y tablas, con resultados/horarios demorados y 10 solicitudes por minuto.
- La cobertura gratuita publicada incluye Premier League, LaLiga y Champions League, pero no la Liga Profesional Argentina.
- Las alineaciones y planteles aparecen en un paquete pago; no resuelve por sí sola lesiones ni noticias.
- Requiere atribución visible: “Data provided by football-data.org”.
- Enlaces: https://www.football-data.org/coverage ; https://www.football-data.org/pricing ; https://www.football-data.org/documentation/faq

## Candidata auxiliar: TheSportsDB

- Dispone de API gratuita para búsquedas y datos deportivos básicos; su documentación advierte que algunos endpoints y límites varían en el nivel gratuito.
- La clave pública 123 permite probar algunos endpoints sin registro; la búsqueda gratuita de equipos está limitada.
- Puede servir para prototipos, escudos o metadatos, pero no debe considerarse fuente principal de lesiones, alineaciones o estadísticas profundas sin pruebas.
- Revisar derechos de imágenes y contenido de terceros antes de reutilizar material.
- Enlaces: https://www.thesportsdb.com/API.php ; https://www.thesportsdb.com/docs/api ; https://api.thesportsdb.com/docs_terms_of_use.php

## Noticias, lesiones y confirmaciones

Para noticias y novedades, empezar por fuentes primarias: comunicados oficiales de clubes, sitios oficiales de competiciones y federaciones, y conferencias/declaraciones publicadas por los propios clubes.

No se encontró todavía una fuente gratuita única que garantice noticias y lesiones completas para las cuatro competiciones. Cada novedad deberá guardar URL, fecha/hora de publicación y fecha/hora de consulta. Los rumores se etiquetarán como tales y no se transformarán en bajas confirmadas.

## Recomendación de prueba

1. Probar API-Football con un partido próximo de cada una de las cuatro competiciones.
2. Verificar por separado fixtures, equipos, lesiones y alineaciones, incluyendo si el dato está disponible antes del encuentro.
3. Medir el consumo de solicitudes con un límite de 100 por día; usar caché y actualizar solo cuando haga falta.
4. Usar football-data.org como alternativa para fixtures/tablas de las tres competiciones europeas, si su plan gratuito y atribución encajan.
5. Mantener noticias oficiales como una capa editorial separada.

## Decisión

No integrar todavía ninguna API en producción. Primero se debe validar cobertura real y condiciones de uso. No contratar planes pagos ni publicar datos de terceros sin revisar licencias y términos.
