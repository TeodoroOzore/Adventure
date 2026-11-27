# Generacion Procedural y Reglas de Worldbuilding

## 1. Arquitectura Procedural Hibrida (100% Offline)

El motor genera aventuras coherentes y altamente rejugables combinando cuatro estructuras complementarias sin depender de modelos de lenguaje:

### 1.1 Grafos Combinatorios (Mundo, Intrigas y Misiones)
El corazon de la rejugabilidad consiste en tratar **NPCs, facciones, motivaciones, secretos, recursos, ubicaciones y objetivos como piezas combinables dentro de grafos**:
- **Grafo Geografico**: Nodos de asentamientos, distritos urbanos, capitales, fuertes, puestos de avanzada, campamentos, caravanas, puertos, ruinas, bosques, selvas, tundras, montañas, desiertos, paramos, pantanos, caminos, rutas comerciales, pasos montanosos, mazmorras, castillos, lagos, rios, mares, naufragios, cementerios navales, cementerios, criptas, fosas comunes, barrios bajos, torres magicas, distritos gremiales, gremios,tabernas, posadas, distritos comercial, mercado negro, templos, santuarios, catedrales, monumentos, ruinas de templos, ruinas de catedrales, ruinas de monumentos,alcantarillas, diferentes distritos o barrios de una ciudad grande o capital (zona roja, barrios bajos, zona comercial, puerto, distrito administrativo, palacio, barrios altos, etc) etc. Todos conectados por aristas con costo de tiempo, riesgo, visibilidad, control faccional, condiciones especiales, etc. Otro tipo de nodos pueden ser eventos o sucesos que ocurren en el mundo que pueden afectar a los nodos geograficos. Ejemplo: Una invasion orca en el Bosque de la Bruma puede hacer que el Bosque de la Bruma sea menos seguro de transitar, o que las rutas comerciales que pasan por el Bosque de la Bruma sean mas peligrosas. los nodos geograficos pueden estar en diferentes biomas que avanzan con el tiempo entre estaciones del año o climas. Pueden ocurrir desastres naturales. EL mundo es un personaje mas, recuerda, avanza, se transforma y cambia con los actores en el y las acciones del jugador y por el contrario las acciones del jugador o de otros actores pueden cambiar los eventos y sucesos que ocurren en el mundo. Otro tipo de nodos pueden ser recursos importantes como minas, campos de cultivo, lagos, rios,  etc. Otro tipo de nodos pueden ser eventos o sucesos que ocurren en el mundo que pueden afectar a los nodos geograficos. Ejemplo: Una invasion orca en el Bosque de la Bruma puede hacer que el Bosque de la Bruma sea menos seguro de transitar, o que las rutas comerciales que pasan por el Bosque de la Bruma sean mas peligrosas. los nodos geograficos pueden estar en diferentes biomas que avanzan con el tiempo entre estaciones del año o climas. Pueden ocurrir desastres naturales. EL mundo es un personaje mas, recuerda, avanza, se transforma y cambia con los actores en el y las acciones del jugador y por el contrario las acciones del jugador o de otros actores pueden cambiar los eventos y sucesos que ocurren en el mundo.
- **Grafo Social y de Intriga**: Cada faccion y NPC relevante se genera con:
  - *Objetivo activo* (ej. controlar una ruta comercial, ocultar una herejia, derrocar a un maestre, contener una plaga, etc.).
  - *Brujula moral / Metodo aceptable* (pragmatico, despiadado, legalista, fanatico, oportunista, etc.).
  - *Secreto o vulnerabilidad* (deuda, traicion pasada, enfermedad oculta, pacto ilicito, escasez de tropas, etc.).
  - *Relaciones dirigidas* hacia otros nodos (alianza fragil, extorsion, rivalidad abierta, infiltracion, etc.).
- **Grafo de Contrato y Sub-misiones**: Al generarse una mision en el gremio, el conflicto principal se vincula con 4 a 8 nodos de sub-misiones. Completar o ignorar cada sub-mision altera nodos del conflicto principal (reduce guardias, revela un pasadizo, desbloquea una opcion de chantaje en dialogo o desactiva un mecanismo letal, etc.).

### 1.2 Maquinas de Estado (Escenarios, Rompecabezas y Mundo Vivo)
- **Rompecabezas y mecanismos**: Se modelan como maquinas de estados finitos parametrizadas por la *seed* (combinaciones de simbolos, compuertas, rituales, deducciones de pistas recolectadas en el analisis). Nunca dependen de adivinar palabras al azar.
- **Transformacion del mundo**: Cada frente de guerra, intriga politica o brote epidemico posee un reloj de progreso (*Doom/Progress Clock*) que avanza cuando el jugador consume tiempo, modificando el estado de regiones enteras si no hay intervencion (o acelerandose a favor de una faccion si el jugador colabora).

### 1.3 Tablas Ponderadas Condicionales
- Seleccionan encuentros de viaje, clima, botin, enfermedades, rumores de taberna y rasgos secundarios.
- Cada entrada define un `weight` base y predicados condicionales (`bioma`, `arquetipoDeSeed`, `reputacion`, `horaDelDia`, `estadoMental`, `faccionDominante`), garantizando que lo generado tenga sentido contextual, historico, etc. determianr el mejor sistema para los biomas, este o los nodos

### 1.4 Gramaticas Generativas con Concordancia
- Ensamblan descripciones atmosfericas, rumores, titulos de contratos y dialogos reactivos combinando fragmentos etiquetados segun tono, estado del lugar y actitud del interlocutor.

---

## 2. Perfiles de Seed y Arquetipos de Campana

Una *seed* configura los pesos macro del mundo, permitiendo tanto semillas balanceadas como semillas con una identidad marcada hacia:
- **Exploracion de mazmorras**: Mayor densidad de complejos subterraneos, reliquias antiguas, trampas, mecanismos y peligros claustrofobicos.
- **Intriga politica**: Predominio de distritos urbanos, casas rivales, secretos cruzados, espionaje, asesinatos encubiertos y diplomacia tensa.
- **Lucha de facciones y guerra a gran escala**: Frentes militares activos, asedios, escasez de suministros, misiones de sabotaje, escolta o traicion estrategica.
- **Camino del heroe / Heroe tragico**: Amenazas crecientes de escala regional donde salvar un enclave suele exigir sacrificar otro recurso, aliado o parte de la propia integridad fisica/mental.
- **Supervivencia**: Clima extremo, escasez severa en mercados, enfermedades frecuentes y rutas letales donde cada racion decide la vida.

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
