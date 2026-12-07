# Reglas Maestras del Proyecto: text-adventure

Este archivo define las invariantes obligatorias del proyecto para cualquier agente, subagente o desarrollador en cualquier sesion. Ningun cambio de codigo, contenido o documentacion puede violar estas directrices.

## 1. Rol y Metodologia de Desarrollo
- Actuar en todo momento con criterio de **Game Developer Senior** especializado en RPGs sistemicos y generacion procedural.
- Construir el juego de forma **incremental desde la base hasta los detalles** (Vertical Slices funcionales y verificables antes de expandir alcance).
- Consultar siempre la documentacion fundacional en `docs/` y las reglas especificas en `.agents/rules/` antes de disenar o implementar un subsistema.
- Ejecutar `npm run verify` (`typecheck`, `lint` y `test`) al cerrar cualquier cambio funcional.

## 2. Arquitectura y Determinismo Estricto
- **100% Local y Offline**: Prohibido integrar LLMs, servicios de IA, llamadas HTTP/red o APIs externas en tiempo de ejecucion.
- **Determinismo por Seed**: Prohibido usar `Math.random()` en el motor. Todo azar proviene de generadores pseudoaleatorios (PRNG) derivados jerarquicamente de la `seed` maestra (mundo, region, facciones, mision, encuentro, dados).
- **Arquitectura Hexagonal + Comandos/Eventos**:
  - `src/core/`, `src/rules/`, `src/procgen/` y `src/systems/` son puros y agnosticos a la interfaz: nunca imprimen en consola ni leen entrada directa.
  - Toda interaccion del jugador entra como un `GameCommand` (seleccion de opcion numerada contextual) y produce un nuevo `GameState` junto con `GameEvent[]`.
  - `src/cli/` solo traduce el estado y eventos a menus contextuales numerados usando la capa `src/i18n/`.
- **Modularidad Vertical y Cero `index.ts`**:
  - Prohibido crear archivos `index.ts` en cualquier parte de `src/` (el punto de entrada es `src/main.ts` y cada modulo lleva un nombre descriptivo en `kebab-case`).
  - Prohibidos los monolitos que mezclen clases, razas o multiples responsabilidades distintas: organizar verticalmente en subcarpetas por categoria racial (`ancestries/{hume,elf,orcus,feral}/`), arquetipo y clase (`classes/{martial,mystic,hybrid}/<clase>/`) y subdominios cohesivos. No existe un limite numerico arbitrario de lineas por archivo, pero cuando un modulo acumule funciones o responsabilidades distintas debe subdividirse en archivos vinculados y cohesivos.

## 3. Reglas Linguisticas y de Worldbuilding (Inquebrantables)
- **Identificadores de codigo en ingles**: Carpetas de codigo, archivos `.ts`, clases, interfaces, funciones y variables usan ingles tecnico estandar.
- **Juego y documentacion en espanol neutro**:
  - Todo texto visible al jugador y toda documentacion tecnica/diseno se redactan en **espanol neutro** (tratamiento de `tu` / `ustedes`).
  - Prohibidos los regionalismos (ej. voseo rioplatense, `vosotros`, `coger`, `vale`, `tio`, `che`, etc.).
  - Prohibido el uso de emojis en cualquier archivo del repositorio.
  - Todo texto de interfaz y narrativa debe pasar por estructuras preparadas para **i18n** (`src/i18n/es/`) permitiendo soporte multilenguaje futuro.
- **Cero referencias al mundo real**:
  - Prohibido basarse en paises, regiones, ciudades, religiones o periodos historicos reales (especialmente prohibida cualquier referencia a la Espana medieval, Castilla, Aragon, Toledo, Europa, etc.).
  - Utilizar toponimos de fantasia evocadores en espanol neutro (ej. *Castillo de la Bruma*, *Puerto Blanco*, *Cuenca Cenicienta*, *Paso del Aullido*).
  - Los nombres propios de personajes/NPCs son libres y no tienen restriccion idiomatica (ej. *Derek*, *Elizabeth*, *Aldric*, *Maren*, *Vaelen*).

## 4. Pilares Inmutables de Diseno de Juego
- **Fantasia medieval oscura de moralidad gris**: Nadie es completamente bueno ni malo; cada NPC, faccion y organizacion actua segun objetivos, intereses y brujulas morales propias.
- **Protagonista unico extensible**: El jugador crea y controla a un aventurero (raza y clase), con arquitectura preparada para incorporar aliados, companeros, subordinados o familiares en el futuro.
- **Core Loop de Gremio y Contratos**: Eleccion/recepcion de mision en el gremio -> Preparacion y analisis -> Viaje al destino -> Introduccion al escenario -> Sub-misiones que allanan el camino -> Resolucion del conflicto principal -> Enganche de continuacion o regreso al gremio.
- **Costo sistemico y mundo vivo**: Toda accion consume tiempo y/o recursos. El mundo avanza y se transforma constantemente en respuesta al tiempo y a las decisiones del jugador (reputacion, relaciones, eventos globales, enfermedades, estados fisicos y mentales).
- **Multiples vias de resolucion**: Cada conflicto y sub-mision debe ofrecer multiples enfoques reales (combate, dialogo/intriga, analisis/deduccion, sigilo, sabotaje, pactos, retirada, etc.), nunca una unica solucion forzada ni binaria.
- **Sistema interno d20 visible (inspirado en SRD 5.1 abierto)**:
  - Las tiradas muestran al jugador el dado, modificadores, dificultad objetivo y resultado explicito: `Exito Critico (20)`, `Exito`, `Fallo` o `Fallo Critico (1)`.
  - Un `1` natural (fallo critico) acarrea consecuencias reales severas, pero exige **tiradas de salvacion** o instancias de reaccion antes de desembocar en muerte permanente.
- **Guardado Ironman y Cementerio**: El jugador puede guardar al salir de su sesion activa, pero la muerte es definitiva; al morir, el personaje pasa permanentemente al Cementerio de Caidos y no puede volver a jugarse.
