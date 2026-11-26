---
trigger: always_on
---

# Flujo de Trabajo Incremental (Game Development Workflow)

Reglas de proceso para desarrollar el juego paso a paso sin deuda tecnica ni desbordamiento de alcance.

## 1. Desarrollo de Abajo hacia Arriba por Capas y Cortes Verticales
1. **Nunca saltar capas**: No programar contenido complejo ni interfaces elaboradas sobre contratos de estado inestables.
2. **Orden de construccion**:
   - Base matematica y determinista (PRNG jerarquico, dados d20, reloj de tiempo, bus de comandos/eventos).
   - Modelo de entidades, atributos, estados fisicos/mentales y serializacion Ironman/Cementerio.
   - Motor procedural base (grafos, tablas condicionales, plantillas i18n en espanol neutro).
   - Primer Corte Vertical completo del Core Loop (Gremio -> Preparacion/Analisis -> Viaje -> Escenario y Sub-misiones -> Conflicto con multiples resoluciones -> Regreso).
   - Expansion progresiva de profundidad (mas razas/clases, intrigas de facciones, guerras, enfermedades, aliados/companeros).

## 2. Definicion de Terminado (Definition of Done) por Hito
Ningun modulo o hito se considera terminado sin cumplir:
- Tipado estricto en TypeScript sin `any` injustificados (`npm run typecheck` en verde).
- Formato y reglas estaticas limpias (`npm run lint` en verde).
- Tests unitarios y de determinismo por seed (`npm test` en verde), comprobando que la misma `seed` + la misma secuencia de comandos produce identico resultado.
- Cumplimiento de los tests guardianes de arquitectura, determinismo e idioma (`tests/guardrails.test.ts`).
- Actualizacion del grafo de conocimiento (`graphify`) al completar modulos estructurales nuevos.
