# Arquitectura Tecnica del Motor

## 1. Enfoque General: Monolito Modular + Hexagonal + Comandos/Eventos

Para garantizar determinismo absoluto por *seed*, facilidad de pruebas automatizadas y desacoplamiento total entre la simulacion del RPG y la presentacion en texto, el proyecto combina:
1. **Monolito Modular en TypeScript estricto**: Separacion clara por dominios dentro de `src/` sin sobrecarga de multiples paquetes.
2. **Fronteras Hexagonales**: El nucleo del motor no conoce la terminal, no imprime texto ni lee teclado.
3. **Flujo de Comandos y Eventos (`Command -> State + Events`)**: Cada opcion numerada elegida por el jugador ingresa como un comando tipado y devuelve el nuevo estado serializable mas la lista de eventos ocurridos en ese turno.

```mermaid
flowchart LR
  CLI["src/cli (Menus Numerados y Render)"] -->|"GameCommand"| ENG["Motor Puro (core / rules / procgen / systems)"]
  ENG -->|"GameState + GameEvent[]"| CLI
  CLI -->|"Claves y parametros"| I18N["src/i18n (Espanol Neutro / Multilenguaje)"]
  ENG <-->|"Snapshot transaccional"| PERSIST["src/persistence (Ironman Save y Cementerio)"]
```

---

## 2. Estructura de Directorios

```text
text-adventure/
├── AGENTS.md                        # Reglas maestras siempre activas para cualquier agente
├── .agents/
│   └── rules/                       # Reglas modulares always_on (idioma, arquitectura, diseno, workflow)
├── docs/                            # Documentacion viva de diseno, arquitectura y hoja de ruta
├── src/
│   ├── core/                        # Cimientos puros: PRNG por seed, reloj global, tipos de comando/evento
│   ├── rules/                       # Reglas d20 abiertas: atributos, dados, salvaciones, razas, clases, estados
│   ├── procgen/                     # Generadores puros: grafos, maquinas de estado, tablas y semillas
│   ├── systems/                     # Sistemas de juego: gremio, viaje, combate, dialogo, analisis, facciones
│   ├── persistence/                 # Guardado transaccional Ironman y archivo del Cementerio de Caidos
│   ├── i18n/                        # Resolucion de textos, plantillas gramaticales y diccionarios
│   │   └── es/                      # Contenido base en espanol neutro
│   ├── cli/                         # Adaptador de terminal: menus contextuales numerados y formato de salida
│   └── main.ts                      # Punto de entrada de la aplicacion (prohibidos archivos index.ts en src/)
└── tests/                           # Pruebas unitarias, determinismo de seeds y tests guardianes
```

### Reglas de dependencia entre capas
- `src/core/` no depende de ninguna otra carpeta de `src/`.
- `src/rules/` depende unicamente de `src/core/`.
- `src/procgen/` depende de `src/core/` y `src/rules/`.
- `src/systems/` orquesta `src/core/`, `src/rules/` y `src/procgen/`.
- `src/persistence/` serializa y valida el `GameState` definido en el motor.
- `src/i18n/` transforma eventos, claves y metadatos gramaticales en texto legible sin mutar el estado del juego.
- `src/cli/` es la unica capa autorizada a interactuar con `process.stdin`, `process.stdout` o `node:readline`.

---

## 3. Determinismo Jerarquico y Prevencion de Seed Drift

En JavaScript/TypeScript `Math.random()` no admite semillas y queda **prohibido** en todo el repositorio.

Para evitar que un ajuste menor en una tabla de botin altere la generacion de las siguientes regiones (*Seed Drift*), el sistema implementa **derivacion jerarquica de PRNG**:

1. El jugador introduce una `seed` (texto o codigo) o el sistema genera una semilla legible inicial.
2. Una funcion hash determinista (ej. `cyrb128` / `FNV-1a`) convierte `masterSeed + namespace` en estados iniciales independientes para un algoritmo PRNG rapido y reproducible (ej. `sfc32` o `xoshiro128**`).
3. Sub-generadores aislados por dominio:
   - `rng.fork('world')`: Arquetipo de campaña, regiones, facciones iniciales.
   - `rng.fork('region:' + regionId)`: Asentamientos, rutas y peligros de esa region.
   - `rng.fork('quest:' + questId)`: Grafo de contrato, sub-misiones, NPCs, secretos y objetivos.
   - `rng.fork('encounter:' + tick + ':' + nodeId)`: Eventos durante viajes o exploracion.
   - `rng.fork('dice')`: Secuencia de tiradas d20 y dados de dano almacenando su cursor exacto dentro del `GameState` para impedir alteraciones al guardar y cargar.

---

## 4. Visibilidad de Tiradas y Eventos Estructurados

Cuando un sistema ejecuta una tirada (ataque, habilidad, analisis, persuasion o salvacion), no devuelve una cadena de texto, sino un evento tipado `DiceRollEvent` con:
- Tipo de tirada y atributo/habilidad asociada.
- Valor natural del `d20` (detectando `20` para `CRITICAL_SUCCESS` y `1` para `CRITICAL_FAILURE`).
- Lista desglosada de bonificadores y penalizadores (atributos, equipo, estados fisicos/mentales, ventaja por analisis previo).
- Total calculado y dificultad objetivo (`DC` o `AC`).
- Grado final de resultado (`CRITICAL_SUCCESS`, `SUCCESS`, `FAILURE`, `CRITICAL_FAILURE`).

La capa `cli` + `i18n` formatea siempre este evento de manera explicita y legible para el jugador antes de narrar la consecuencia.

---

## 5. Persistencia Ironman y Cementerio

1. **Partida activa (`saves/`)**:
   - Contiene el `GameState` completo, incluidos los cursores actuales del PRNG, el reloj del mundo, el grafo activo y el historial resumido.
   - Se escribe de forma atomica (archivo temporal + renombrado) al salir y tras hitos criticos (tiradas irreversibles, cambio de escena, dano letal) para garantizar la integridad del modo *Ironman*.
2. **Transicion a muerte permanente (`cemetery/`)**:
   - Si un aventurero cae a 0 puntos de golpe o sufre una condicion letal, entra en estado critico sujeto a **tiradas de salvacion**.
   - Solo si falla las salvaciones correspondientes se confirma la muerte definitiva: el archivo en `saves/` se elimina y se escribe un registro inmutable en `cemetery/` con su nombre, raza, clase, *seed*, dias sobrevividos, facciones marcadas y causa de muerte.

---

## 6. Internacionalizacion (i18n) Preparada para Multilenguaje

- Todo texto visible reside bajo `src/i18n/<locale>/` (iniciando con `es` en espanol neutro).
- Las plantillas admiten interpolacion de variables y **metadatos gramaticales** (genero masculino/femenino y numero singular/plural) para evitar errores tipicos de ensamblado procedural como *"un espada oxidado"*.
- Agregar otro idioma en el futuro consistira en anadir `src/i18n/<nuevo_locale>/` respetando las mismas claves semanticas sin tocar `core`, `rules`, `procgen` ni `systems`.
