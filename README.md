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

Todavía no hay APIs conectadas ni información en vivo.
