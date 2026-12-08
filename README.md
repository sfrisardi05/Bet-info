# Bet-info

Plataforma informativa de fútbol: previas, posibles formaciones, bajas, noticias, estadísticas y pronósticos explicables.

## Prototipo técnico

Requiere Node.js 20 o superior. No necesita dependencias externas ni claves API para ejecutar la demostración.

```bash
npm test
npm run demo
```

## Motor de contraste

`src/verification/verifyFact.js` clasifica evidencia recopilada por futuras integraciones:

- `confirmed`: una fuente oficial actual respalda el dato y no hay contradicción confiable detectada.
- `probable`: coinciden al menos dos fuentes periodísticas independientes.
- `in_doubt`: existen contradicciones entre fuentes confiables.
- `not_verified`: evidencia insuficiente o desactualizada.

El motor no navega Internet por sí mismo ni certifica automáticamente la calidad real de un portal. Las futuras integraciones deberán recopilar URL, fuente, fecha de publicación y fecha de consulta. Los datos de ejemplo son ficticios.

## Criterio de posibles formaciones

Bet-info puede publicar un once tentativo antes de la confirmación oficial, pero debe etiquetar cada jugador por separado:

- `confirmed`: figura en una publicación oficial del club, liga o competición.
- `probable`: dos o más medios independientes y recientes lo ubican como titular.
- `possible`: un medio identificable y reciente lo menciona como posible titular; se muestra como posibilidad, nunca como confirmado.
- `in_doubt`: hay versiones periodísticas contradictorias.
- `not_enough_info`: no hay evidencia reciente suficiente; no se inventan nombres para completar el equipo.

La clasificación se basa en evidencia publicada en las últimas 48 horas, con fuente y URL. La formación completa también debe llevar una etiqueta general y aclarar que puede cambiar hasta la publicación oficial. La IA puede ordenar y explicar la evidencia, pero no convertir una inferencia propia en un dato periodístico.

Todavía no hay APIs conectadas ni información en vivo.
