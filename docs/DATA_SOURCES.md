# Fuentes de datos y protocolo de verificación

Fecha de revisión: 2026-12-08.

## Objetivo

Construir previas de partidos con datos contrastados. La API será una fuente estructurada, no una verdad absoluta. Cuando un dato sea dudoso, incompleto o contradictorio, Bet-info debe buscar evidencia adicional en portales gratuitos y fuentes oficiales.

## Candidata para datos estructurados: API-Football

- Plan gratuito publicado: 100 solicitudes por día y 10 por minuto.
- Su lista de endpoints incluye fixtures, tablas, equipos, alineaciones, lesiones, estadísticas, jugadores y predicciones.
- La cobertura real varía según competición, temporada y endpoint. Hay que probar cada campo en las cuatro competiciones antes de integrarlo.
- Enlaces: https://www.api-football.com/pricing/ ; https://www.api-football.com/documentation-v3

## Fuentes web gratuitas para contraste

### Argentina
- TyC Sports: noticias de Liga Profesional y clubes. https://www.tycsports.com/liga-profesional-de-futbol.html
- Olé: noticias, previas y posibles formaciones. https://buscador.ole.com.ar/tema/liga-profesional-de-futbol.html
- Prioridad superior para confirmar: comunicados oficiales de clubes, Liga Profesional y AFA.

### Premier League y LaLiga
- Injury Wire: lectura gratuita, seguimiento de lesiones y suspensiones en Premier League y LaLiga; sus entradas enlazan las fuentes originales. https://www.injurywire.com/
- Sitios oficiales de clubes y competiciones: prioridad para partes médicos, sanciones y confirmaciones.
- ESPN, BBC Sport, Sky Sports, AS y Marca pueden servir como fuentes periodísticas complementarias; verificar siempre el artículo original, su fecha y el dato concreto.

### Champions League
- UEFA y sitios oficiales de los clubes participantes son la primera referencia para sanciones, convocatorias y confirmaciones.
- Portales deportivos generalistas pueden aportar contexto y noticias, pero no reemplazan una confirmación oficial.

## Otras APIs y proveedores evaluados

### football-data.org
- El plan gratuito publica cobertura de 12 competiciones, fixtures y tablas, con datos demorados; no ofrece todas las alineaciones y lesiones que requiere nuestro producto.
- La cobertura gratuita incluye varias competiciones europeas, pero no resuelve por sí sola Liga Profesional Argentina ni la capa de noticias.
- Requiere atribución visible: “Data provided by football-data.org”.
- Enlaces: https://www.football-data.org/coverage ; https://www.football-data.org/pricing ; https://www.football-data.org/documentation/faq

### TheSportsDB
- API gratuita para metadatos y datos deportivos básicos, con límites y cobertura variables.
- Puede servir como apoyo para prototipos, equipos o escudos; no asumir que cubre lesiones y alineaciones actuales.
- Revisar derechos de imágenes y contenido antes de reutilizar.
- Enlaces: https://www.thesportsdb.com/API.php ; https://www.thesportsdb.com/docs/api ; https://api.thesportsdb.com/docs_terms_of_use.php

### Injury Wire
- Sitio gratuito para consultar lesiones de Premier League y LaLiga, con actualización frecuente y enlaces a fuentes originales.
- No cubre por sí solo Liga Profesional Argentina ni Champions League de manera integral.
- Útil como fuente secundaria independiente para contrastar bajas.
- Fuente: https://www.injurywire.com/expert-blog/football-injury-news-and-data/

### LeagueSpy / Football Feeds
- Publican información especializada de lesiones, ausencias y alineaciones probables, pero funcionan como servicios comerciales o de precio bajo consulta; no asumir que son gratuitos.
- No forman parte de la primera arquitectura sin una evaluación posterior de costos y licencias.
- Enlaces: https://leaguespy.com/api ; https://footballfeeds.com/coverage/argentina-liga-profesional/

## Protocolo de contraste de Bet-info

1. Obtener el dato inicial de la API y registrar proveedor, endpoint, identificador del partido, fecha/hora de consulta y respuesta original.
2. Clasificar el dato: confirmado, probable, dudoso, contradictorio o sin verificar.
3. Buscar una segunda fuente independiente cuando el dato sea dudoso, incompleto, sensible para el análisis o potencialmente desactualizado.
4. Priorizar fuentes oficiales: club, liga, federación o competición. Después, medios reconocidos y portales especializados que enlacen sus fuentes.
5. Comparar fechas de publicación y actualización. Una noticia vieja no confirma el estado actual de un jugador.
6. Si dos fuentes fiables discrepan, mostrar la discrepancia y ambas referencias; no elegir arbitrariamente una versión.
7. Si no hay confirmación suficiente, mostrar “sin confirmar” o “dato no disponible”. Nunca completar con una invención de IA.
8. Guardar URL, título, medio, fecha de publicación si está disponible, fecha/hora de consulta y fragmento o dato respaldado.
9. La IA puede resumir y explicar evidencia, pero no convertir rumores en hechos ni fabricar citas.
10. Respetar términos de uso, robots, derechos de autor y límites de cada portal. No copiar artículos completos ni hacer scraping contrario a sus condiciones.

## Etiquetas visibles en la ficha del partido

- **Confirmado:** comunicado oficial o evidencia primaria inequívoca.
- **Probable:** respaldado por fuentes periodísticas fiables, pero aún no oficial.
- **En duda:** hay versiones incompletas o contradictorias.
- **No verificado:** no encontramos evidencia suficiente.

Las formaciones se mantienen como probables hasta la publicación de la alineación oficial. Las bajas deben distinguir lesión, sanción, decisión técnica y duda, siempre que la fuente lo permita.

## Prueba antes de integrar

Probar un partido próximo de cada competición y verificar fixtures, planteles, lesiones y alineaciones. Para cada campo, comparar la API con al menos una fuente web gratuita y, cuando sea relevante, una fuente oficial. Medir consumo del límite diario y guardar evidencia de los casos en que las fuentes coinciden o discrepan.

## Decisión

No integrar ni contratar todavía. Primero validar cobertura, calidad, actualidad y condiciones de uso. No pagar servicios sin autorización expresa.
