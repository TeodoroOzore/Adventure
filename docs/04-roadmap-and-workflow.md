# Hoja de Ruta y Flujo de Trabajo Incremental

## 1. Filosofia de Desarrollo

Construimos el juego como ingenieros de sistemas de videojuegos: **de los cimientos matematicos hacia los sistemas emergentes, y de los sistemas hacia el volumen de contenido**. Ninguna mecanica avanzada se programa sin que la capa inferior este tipada, probada y verificada de forma determinista.

---

## 2. Fases de Construccion (Roadmap)

### Fase 0: Workspace, Workflow y Reglas Permanentes (Completada)
- Inicializacion de repositorio Git, configuracion estricta de TypeScript sobre Node 24, Biome y Vitest.
- Blindaje de reglas permanentes en `AGENTS.md`, `.agents/rules/` y tests guardianes automatizados (`tests/guardrails.test.ts`).
- Documentacion base de vision, arquitectura, generacion procedural y hoja de ruta.

### Fase 1: Cimientos del Motor Determinista (Core + Dados + Reloj) (Completada)
- Modulo PRNG determinista con derivacion jerarquica por *seed* y serializacion de estado.
- Motor matematico de dados estilo SRD d20 (`d4` a `d20`, modificadores, ventaja/desventaja, `Exito Critico (20)` y `Fallo Critico (1)`).
- Reloj global de tiempo (turnos, horas, dias, ciclo dia/noche, etc.) y contadores de recursos base (comida, agua, dinero, etc.).
- Bus puro de `GameCommand` -> `GameState` + `GameEvent[]`.

### Fase 2: El Aventurero, Estados y Persistencia Ironman (Completada)
- Modelo de entidad `Actor` extensible (protagonista hoy; aliados/companeros/subordinados/familiares manana).
- Sistema de atributos, habilidades, puntos de golpe, umbrales de colapso y **tiradas de salvacion** previas a la muerte definitiva.
- Primer conjunto base de **razas** y **clases** diferenciadas mecanicamente.
- Inventario, equipo, botin y arquitectura de **estados fisicos, mentales y enfermedades**.
- Sistema de guardado transaccional al salir (`saves/`) y **Cementerio de Caidos** (`cemetery/`).

### Fase 3: Infraestructura i18n, Motor Procedural Base y Menus CLI (Completada)
- Motor `i18n` en espanol neutro con soporte de interpolacion estricta, concordancia gramatical completa (`el`/`la`/`al`/`del`, excepcion `a/ha` tonica, flexion de adjetivos), catalogos enriquecidos y gramaticas recursivas deterministas.
- Constructores y validadores de grafos (conectividad 100%, 3 a 8 caminos distintos, sub-misiones/objetivos secundarios y derivados), Modelo Hibrido de Biomas (36 biomas + 81 tipos de locacion), tablas ponderadas condicionales, maquinas de estado, relojes de progreso y perfiles multi-enfoque por *seed* + *sub-seeds* (26 arquetipos de situacion).
- Adaptador `src/cli/` en Node puro con menus contextuales numerados, creacion de personaje (`STANDARD_ARRAY`, `POINT_BUY` y `4d6 drop lowest`), acciones de clase, visor de mundo/rumores, combate tactico interactivo, barra de estado con fecha/hora y visor transparente de tiradas d20.

### Fase 4: Primer Corte Vertical Jugable (Core Loop Completo)
- Implementacion de punta a punta de un ciclo completo desde el **Gremio**:
  1. Seleccion de mision generada por *seed*.
  2. Fase de **Preparacion y Analisis** con impacto real en el escenario.
  3. **Viaje** con consumo de tiempo/recursos y encuentro procedural.
  4. **Escenario con sub-misiones** conectadas en grafo al conflicto central.
  5. **Conflicto principal con multiples vias de resolucion** (al menos combate tactico, dialogo/negociacion, infiltracion/sigilo y mecanismo/analisis).
  6. Resolucion con consecuencias de reputacion, botin y enganche o regreso al gremio.

### Fase 5: Mundo Vivo, Facciones e Intriga Combinatoria
- Generador de grafos sociales y politicos combinando NPCs, facciones, objetivos, brujulas morales y secretos.
- Sistema de reputacion multidimensional (facciones, asentamientos, individuos) con reacciones activas del mundo.
- Relojes de transformacion del mundo que avanzan con el tiempo consumido por el jugador.

### Fase 6: Escala Mayor, Enfermedades y Arquetipos de Seed
- Eventos regionales dinamicos: guerras a gran escala, asedios, crisis economicas y brotes de enfermedades.
- Maquinas de estado avanzadas para rompecabezas de multiples etapas e investigaciones complejas.
- Calibracion de perfiles de *seed* (mazmorras, intriga, guerra, camino del heroe, heroe tragico, supervivencia).

### Fase 7: Compania, Expansion de Contenido y Pulido
- Activacion del sistema de **aliados, companeros, subordinados y familiares** sobre la interfaz `Actor`.
- Expansion del catalogo de razas, clases, trasfondos, objetos y plantillas gramaticales.
- Pruebas masivas de balance por simulacion automatizada de miles de *seeds*.

---

## 3. Flujo de Trabajo por Funcionalidad

Para cada hito o tarea nueva se sigue este ciclo estricto:
1. **Alineacion y diseno**: Revisar `docs/` y aclarar cualquier ambiguedad funcional con el usuario antes de tocar codigo.
2. **Contratos y tipos**: Definir interfaces de estado, comandos y eventos en TypeScript estricto.
3. **Implementacion pura + i18n**: Escribir la logica en el motor sin texto incrustado y registrar las cadenas en `src/i18n/es/`.
4. **Pruebas y verificacion**:
   - Escribir tests unitarios y tests de determinismo por *seed* en `tests/`.
   - Ejecutar `npm run verify` (`typecheck` + `lint` + `test`, incluyendo `guardrails.test.ts`).
5. **Actualizacion arquitectonica**: Actualizar `graphify` y la documentacion cuando cambien modulos o relaciones estructurales.
