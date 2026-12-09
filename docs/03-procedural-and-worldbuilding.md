# Generacion Procedural y Reglas de Worldbuilding

## 1. Arquitectura Procedural Hibrida (100% Offline)

El motor genera aventuras coherentes y altamente rejugables combinando cuatro estructuras complementarias sin depender de modelos de lenguaje:

### 1.1 Grafos Combinatorios (Mundo, Intrigas y Misiones)
El corazon de la rejugabilidad consiste en tratar **NPCs, facciones, motivaciones, secretos, recursos, ubicaciones y objetivos como piezas combinables dentro de grafos**:
- **Grafo Geografico**: Nodos de asentamientos, distritos urbanos, capitales, fuertes, puestos de avanzada, campamentos, caravanas, puertos, ruinas, bosques, selvas, tundras, montanas, desiertos, paramos, pantanos, caminos, rutas comerciales, pasos montanosos, mazmorras, castillos, lagos, rios, mares, naufragios, cementerios navales, cementerios, criptas, fosas comunes, barrios bajos, torres magicas, distritos gremiales, gremios, tabernas, posadas, distritos comerciales, mercado negro, templos, santuarios, catedrales, monumentos, alcantarillas, distritos de una ciudad grande o capital (zona roja, barrios bajos, zona comercial, puerto, distrito administrativo, palacio, barrios altos) y nodos de recursos estrategicos (minas, campos de cultivo, fuentes de agua). Todos conectados por aristas con costo de tiempo, riesgo, visibilidad, control faccional y condiciones especiales.
  - **Modelo Hibrido de Biomas (Decision Fija)**: Cada nodo geografico (o region que agrupa nodos) almacena su `biomeId` persistente y su estado mutable (peligro local, clima activo, control faccional, eventos activos como invasiones, brotes o desastres naturales). Las **tablas ponderadas condicionales** no definen el bioma de forma aislada: reciben el contexto del nodo actual y del reloj global (`biomeId`, estacion del ano, fase del dia, eventos activos, arquetipo de *seed*) para filtrar y ponderar encuentros, clima, botin, enfermedades y descripciones.
  - **Eventos sobre el Grafo**: Los sucesos del mundo (ej. una invasion orca en el *Bosque de la Bruma*, una helada o una plaga) se vinculan a nodos o regiones y modifican dinamicamente su riesgo, accesibilidad y tablas contextuales. El mundo es un personaje mas: recuerda, avanza entre estaciones, se transforma con los actores y reacciona a las decisiones del jugador.
- **Grafo Social y de Intriga**: Cada faccion y NPC relevante se genera con:
  - *Objetivo activo* (ej. controlar una ruta comercial, ocultar una herejia, derrocar a un maestre, contener una plaga, etc.).
  - *Brujula moral / Metodo aceptable* (pragmatico, despiadado, legalista, fanatico, oportunista, etc.).
  - *Secreto o vulnerabilidad* (deuda, traicion pasada, enfermedad oculta, pacto ilicito, escasez de tropas, etc.).
  - *Relaciones dirigidas* hacia otros nodos (alianza fragil, extorsion, rivalidad abierta, infiltracion, etc.).
- **Grafo de Contrato y Sub-misiones**: Al generarse una mision en el gremio, el conflicto principal se vincula con nodos de **sub-misiones**, **objetivos secundarios** y **objetivos derivados** (con conectividad total sin nodos aislados y entre 3 y 8 rutas distintas hacia el conflicto principal). Completar o ignorar cada rama altera nodos del conflicto principal (reduce guardias, revela un pasadizo, desbloquea una opcion de chantaje en dialogo o desactiva un mecanismo letal).
- **Separacion Biomas vs. Tipos de Locacion**: Los **Biomas** representan el ecosistema ambiental (clima, peligros, recursos unicos y biomas vecinos coherentes), mientras que los **Tipos de Locacion** (asentamientos, distritos, fortalezas, ruinas, mazmorras, enclaves misticos o salvajes) se alojan sobre biomas anfitriones compatibles (`allowedHostBiomes`, por ejemplo una ciudad en los arboles en bosque profundo o jungla). Los nodos soportan un `planeId` opcional (por defecto `'MATERIAL'`) para extensibilidad futura.

### 1.2 Maquinas de Estado (Escenarios, Rompecabezas y Mundo Vivo)
- **Rompecabezas y mecanismos**: Se modelan como maquinas de estados finitos parametrizadas por la *seed* (combinaciones de simbolos, compuertas, rituales, deducciones de pistas recolectadas en el analisis). Nunca dependen de adivinar palabras al azar.
- **Transformacion del mundo**: Cada frente de guerra, intriga politica o brote epidemico posee un reloj de progreso (*Doom/Progress Clock*) que avanza cuando el jugador consume tiempo, modificando el estado de regiones enteras si no hay intervencion (o acelerandose a favor de una faccion si el jugador colabora).

### 1.3 Tablas Ponderadas Condicionales
- Seleccionan encuentros de viaje, clima, botin, enfermedades, rumores de taberna y rasgos secundarios.
- Cada entrada define un `weight` base y predicados condicionales (`biomeId` del nodo actual, `arquetipoDeSeed`, `reputacion`, `estacion`, `horaDelDia`, `estadoMental`, `faccionDominante`, `eventosActivos`), garantizando que lo generado tenga coherencia geografica, contextual e historica bajo el **Modelo Hibrido de Biomas**.

### 1.4 Gramaticas Generativas con Concordancia
- Ensamblan descripciones atmosfericas, rumores, titulos de contratos y dialogos reactivos combinando fragmentos etiquetados segun tono, estado del lugar y actitud del interlocutor.

---

## 2. Perfiles de Seed, Sub-Seeds y Mundo Multi-Enfoque

Una *seed* maestra combinada con *sub-seeds* regionales **no encierra al mundo en un unico genero**:
- El mundo desarrolla **multiples enfoques en simultaneo** (intriga politica, conspiraciones, luchas mercantiles, exploracion de mazmorras, caza de tesoros, frentes de guerra, guerras santas o religiosas, invasiones y resistencias, nigromantes, entidades oscuras, conflictos nobles, defensa o derrota de facciones, supervivencia, fundacion de comunidades, caminos de heroe, antiheroe, venganza, villano o tragedia).
- La *seed* maestra y las *sub-seeds* determinan el **punto de inicio, el escenario inicial y la distribucion de presiones por region** (por ejemplo, comenzar en una megaurbe con guerras de casas nobles e intrigas, mientras otras regiones del mismo mundo viven asedios, plagas o incursiones en mazmorras), permitiendo que el jugador elija libremente que frentes seguir o hacia donde llevar su historia.

---

## 3. Reglas Estrictas de Idioma y Construccion de Mundo

Estas normas rigen toda creacion de texto y datos del proyecto:

### 3.1 Espanol Neutro Obligatorio
- Emplear siempre espanol neutro claro, sobrio y evocador, acorde a una obra de fantasia oscura.
- Tratamiento estandar: **`tu`** (singular) y **`ustedes`** (plural).
- **Terminantemente prohibido**:
  - Regionalismos de Espana (`vosotros`, `vuestro`, `os` enclitico de segunda plural, `coger`, `vale`, `chaval`, `tio`, `ostia`).
  - Regionalismos de America Latina (voseo `vos tenes`, `che`, `boludo`, `wey`, `ahorita`, `platicar`, etc.).
  - Lenguaje moderno anacronico (jerga corporativa o tecnologica fuera de lugar en el mundo del juego).
  - Emojis o simbolos graficos decorativos.

### 3.2 Prohibicion de Referencias al Mundo Real
- El mundo es **100% ficticio**. No debe existir ninguna alusion a paises, reinos historicos, ciudades, mares, monedas especificas ni religiones del mundo real.
- Queda especificamente prohibido tomar nombres, titulos especificos o toponimos de la **Espana medieval** (nada de *Castilla*, *Toledo*, *Aragon*, *Cordoba*, *Reconquista*, *Tercio*, *Hidalgo de...*, etc.).

### 3.3 Criterio para Nombres de Lugares y Personajes
- **Lugares y Toponimos**: Usar libremente nombres de fantasia evocadores en espanol neutro (ej. *Castillo de la Bruma*, *Puerto Blanco*, *Cuenca Cenicienta*, *Torre del Vigia Quebrado*, *Bosque de la Escarcha*, *Ciudadela Hundida*) combinados cuando convenga con nombres ficticios originales de regiones o continentes (ej. *Vaelor*, *Kharath*, *Valle de Oren*).
- **Nombres Propios de NPCs**: Los nombres de pila de los personajes no tienen idioma obligatorio; pueden coexistir con total naturalidad nombres como *Derek*, *Elizabeth*, *Aldric*, *Helena*, *Garrick*, *Maren*, *Soren*, *Tomas*, *Valeria* o *Kael*.
