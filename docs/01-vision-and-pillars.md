# Vision, Fantasia Central y Pilares de Diseno

## 1. Fantasia Central y Tono

`text-adventure` (nombre en clave) es un juego de rol y aventuras basado puramente en texto, 100% local y offline, impulsado por generacion procedural determinista mediante *seeds*.

El juego situa al jugador en un universo original de **fantasia medieval oscura con trasfondos de moralidad gris**. En este mundo no existen fuerzas del bien absoluto ni del mal puro: cada individuo, gremio, faccion, orden u organizacion persigue sus propios intereses, responde a necesidades concretas y opera bajo su propia brujula moral. Ayudar a una faccion puede estabilizar una frontera a costa de oprimir un asentamiento; destruir a un tirano local puede desatar una guerra de sucesion o una hambruna.

El jugador crea y encarna a **un unico aventurero**, eligiendo entre distintas **razas** y **clases** que definen capacidades, percepciones, afinidades y opciones contextuales. La arquitectura contempla desde su base la futura incorporacion de **aliados, companeros, subordinados o familiares** que acompanen al protagonista.

### Taxonomia de Razas (4 categorias, 14 razas)
- **Hume**: Humano, Enano, Goliat (gigantes de 2 a 3 metros) y Gnomo.
- **Elfos**: Alto Elfo, Elfo Oscuro, Elfo Silvano y Elfo Oceanico.
- **Orcus**: Orco, Troll y Goblin.
- **Feral**: Saurio (hombre lagarto), Ratosh (hombre rata) y Galik (hombre felino).

### Catalogo de Clases (14 clases)
- Guerrero, Monje, Paladin, Sacerdote, Explorador, Picaro, Mago, Hechicero, Bardo, Brujo, Barbaro, Druida, Convocador y Chaman.

Segun la *seed* utilizada, el mundo generado articula y combina distintos arquetipos de experiencia:
- Exploracion de mazmorras y ruinas olvidadas.
- Intriga politica, espionaje y conspiraciones urbanas.
- Lucha de facciones por territorio, rutas o reliquias.
- Guerras a gran escala que transforman regiones enteras.
- Camino del heroe en un entorno cinico y hostil.
- Arco de heroe tragico marcado por sacrificios y secuelas.
- Supervivencia cruda frente a escasez, clima y plagas.

---

## 2. El Bucle Principal (Core Loop)

Toda partida se estructura alrededor de ciclos de aventura claros, interconectados con la simulacion global del mundo:

```mermaid
flowchart TD
  A["1. Gremio: Elegir o recibir mision"] --> B["2. Preparacion y Analisis"]
  B --> C["3. Viaje al destino (ciudad o tierra lejana)"]
  C --> D["4. Introduccion al escenario"]
  D --> E["5. Sub-misiones que allanan el camino"]
  E --> F["6. Resolucion del conflicto principal (multiples vias)"]
  F --> G{"Consecuencia del arco"}
  G -->|"Enganche narrativo"| B
  G -->|"Cierre de contrato"| H["7. Regreso al Gremio y transformacion del mundo"]
  H --> A
```

1. **Gremio (Eleccion o asignacion de mision)**: El jugador consulta contratos disponibles, rumores o encargos directos de facciones/contactos, evaluando pago, riesgos conocidos, plazos y actores involucrados.
2. **Preparacion y Analisis**: Gestion de inventario, compra o recoleccion de consumibles, ajuste de equipo, investigacion previa de pistas y estudio de debilidades o rutas antes de partir. Invertir tiempo aqui mejora las probabilidades futuras, pero el reloj del mundo avanza.
3. **Viaje al destino**: Desplazamiento hacia tierras lejanas o hacia distritos especificos dentro de la misma ciudad, gestionando recursos, encuentros emergentes, clima y desgaste.
4. **Introduccion al escenario**: Presentacion del contexto local, tensiones activas, facciones presentes, amenazas visibles y oportunidades iniciales.
5. **Sub-misiones de aproximacion**: Objetivos secundarios y opcionales que preparan el terreno para el conflicto central (obtener llaves o secretos, sabotear suministros enemigos, ganar el favor de un informante, descifrar un mecanismo antiguo o asegurar una ruta de escape).
6. **Resolucion del conflicto principal**: Confrontacion del nucleo del contrato mediante multiples caminos posibles segun decisiones previas, construccion del personaje y estado del entorno.
7. **Enganche o cierre**: El desenlace puede abrir una cadena mayor de eventos (continuacion directa de la trama) o cerrar el contrato permitiendo regresar al gremio con el botin, la reputacion alterada y un mundo transformado por lo ocurrido.

---

## 3. Interaccion por Menus Contextuales Numerados

El juego prescinde de *parsers* de texto libre ambiguos y utiliza **menus dinamicos de opciones numeradas**. Las opciones disponibles cambian segun la situacion activa y el estado del personaje:
- **Exploracion y viaje**: Rutas disponibles, acampar, rastrear, forrajear, inspeccionar puntos de interes.
- **Dialogo con NPCs y facciones**: Persuasion, intimidacion, engaño, intercambio de favores, soborno, indagacion de secretos o ruptura de negociaciones.
- **Analisis**: Evaluar terreno, estudiar comportamiento enemigo, examinar cerraduras/trampas, deducir conexiones entre pistas.
- **Combate por turnos**: Ataques fisicos o habilidades de clase, uso de objetos, maniobras tacticas, cobertura o retirada.
- **Situaciones personales**: Gestionar heridas, tratar enfermedades, descansar, lidiar con crisis mentales, dilemas morales o mantenimiento de equipo.

---

## 4. Pilares Centrales e Innegociables

### Pilar 1: Costo sistemico de tiempo y recursos
Ninguna accion es gratuita. Explorar una sala adicional, investigar un rumor en la taberna, curarse o viajar por un camino seguro consume **tiempo** (turnos, horas, dias) y/o **recursos** (raciones, suministros medicos, luz, oro, energia). La administracion del tiempo es una decision tactica constante.

### Pilar 2: Sistema interno d20 visible y letalidad justa
Todas las acciones con incertidumbre, ataques, probabilidades de impacto y calculos de dano (tanto del jugador como de enemigos y peligros ambientales) se resuelven con un motor matematico inspirado en las reglas abiertas del **SRD 5.1 (d20)**:
- **Transparencia total**: El jugador siempre ve el desglose de la tirada (`d20 natural + modificadores vs CD/CA`) junto con la etiqueta explicita del grado de exito:
  - `Exito Critico (20)`
  - `Exito`
  - `Fallo`
  - `Fallo Critico (1)`
- **Azar implacable con margen de reaccion**: El resultado de los dados se respeta sin manipulacion oculta. Obtener un `1` natural (fallo critico) desencadena consecuencias severas reales; sin embargo, antes de que un fallo critico o colapso derive en muerte definitiva, el jugador debe afrontar **tiradas de salvacion** e instancias de supervivencia que le permitan luchar por su vida o escapar con secuelas graves.

### Pilar 3: Multiples vias de resolucion y resultados
Ningun escenario ni conflicto principal se limita a una unica respuesta correcta ni a un dilema binario simple. Un mismo contrato puede resolverse mediante combate directo, emboscada tactica, negociacion diplomatica, chantaje con secretos obtenidos en sub-misiones, sigilo e infiltracion, resolucion de rompecabezas logicos, alianzas con una faccion rival o incluso el abandono calculado asumiendo el golpe a la reputacion.

### Pilar 4: Mundo reactivo en constante transformacion
El mundo evoluciona mientras el jugador actua:
- **Reputacion y relaciones**: Las acciones generan fama, infamia, deudas, alianzas y enemistades personales o faccionales. El mundo responde abriendo mercados negros, enviando cazarrecompensas, ofreciendo contratos exclusivos o cerrando puertas.
- **Estados fisicos, mentales y enfermedades**: El aventurero sufre fatiga, fracturas, envenenamiento, miedo, paranoia, estres o infecciones, afectando sus tiradas y habilitando o bloqueando opciones de menu. Asimismo, plagas, hambrunas, asedios o eventos globales alteran asentamientos y rutas enteras.

### Pilar 5: Muerte permanente (Permadeath) y Cementerio
El peligro tiene peso real porque la muerte es definitiva:
- El jugador puede **guardar partida al salir** de su sesion para continuar mas tarde, bajo un esquema transaccional (*Ironman*) que impide recargar estados previos para deshacer malas decisiones.
- Si el personaje muere tras agotar sus tiradas de salvacion, su partida activa se cierra de forma irreversible y su ficha, hazanas y causa de muerte quedan registradas para siempre en el **Cementerio de Caidos**.
