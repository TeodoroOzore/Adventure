---
trigger: always_on
---

# Arquitectura, Determinismo y Generacion Procedural

Reglas tecnicas obligatorias para preservar el determinismo por seed, el funcionamiento 100% offline y el desacoplamiento del motor.

## 1. Ejecucion 100% Offline y Prohibicion de IA/Red
- El juego funciona integramente en local sin conexion a internet.
- Prohibido importar SDKs de LLMs/IA o usar `fetch`, `http`, `https`, `net` o WebSockets en el codigo del juego.

## 2. Determinismo Jerarquico por Seed
- **Prohibicion total de `Math.random()`** en `src/`.
- Todo numero pseudoaleatorio debe provenir del modulo PRNG en `src/core/rng/`.
- Para evitar **Seed Drift** (que un cambio menor altere todo el mundo), el PRNG maestro deriva sub-generadores aislados mediante hash determinista de ruta/contexto:
  - `worldRng` (geografia macro, facciones, tono de la seed)
  - `regionRng` (asentamientos, rutas, peligro local)
  - `questRng` (grafo de mision, sub-misiones, secretos, motivaciones)
  - `encounterRng` (eventos de viaje, emboscadas, clima)
  - `combatRng` / `diceRng` (tiradas d20 y tablas de dano)

## 3. Modelo Procedural Hibrido
- **Grafos combinatorios**: El mundo, las intrigas politicas, las cadenas de sub-misiones y las relaciones entre NPCs, facciones, secretos y objetivos se modelan como grafos dirigidos/no dirigidos validados tras su generacion (garantizando que todo conflicto tenga multiples rutas validas de resolucion).
- **Maquinas de estado**: Regulan fases del Core Loop, combate por turnos, estados fisicos/mentales, enfermedades y rompecabezas/mecanismos.
- **Tablas ponderadas condicionales y Modelo Hibrido de Biomas**: Los biomas residen como propiedades/regiones persistentes y mutables en los nodos del grafo geografico (`biomeId`, clima, peligro, control faccional, eventos activos), mientras que las tablas ponderadas condicionales leen ese contexto del nodo junto con el reloj global y el arquetipo de seed para filtrar y ponderar encuentros, botin, clima, enfermedades y rasgos.
- **Gramaticas y plantillas i18n**: Ensamblan descripciones, rumores y dialogos en `src/i18n/` sin logica acoplada al motor.

## 4. Fronteras Hexagonales y Flujo Comando -> Evento
- `src/cli/` depende del motor e `i18n`, pero **ningun modulo del motor puede importar desde `src/cli/`**.
- La interfaz presenta **menus contextuales con opciones numeradas** segun la situacion activa (gremio, preparacion, viaje, exploracion, dialogo, analisis, situacion personal, combate).
- Seleccionar una opcion envia un `GameCommand` al motor, el cual calcula tiradas, costos de tiempo/recursos y mutaciones del mundo, devolviendo `{ state, events }`.
