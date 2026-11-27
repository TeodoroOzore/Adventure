---
trigger: always_on
---

# Pilares de Diseno RPG y Reglas de Sistema

Directrices de diseno de juego que todo sistema mecanico y generador de contenido debe respetar.

## 1. Moralidad Gris y Mundo Reactivo
- Ninguna faccion, organizacion o NPC se disena como "puro bien" o "puro mal". Toda entidad relevante posee **objetivos concretos, recursos deseados, temores y una brujula moral propia**.
- El mundo no espera estatico al jugador: cada accion consume **tiempo y/o recursos** (turnos, raciones, antorchas, suministros, oro, energia). El avance del reloj global actualiza frentes de facciones, plazos de misiones, propagacion de rumores o enfermedades y disponibilidad de oportunidades.

## 2. Protagonista, Escalabilidad de Grupo y Estados
- El jugador crea y controla a **un unico aventurero** eligiendo raza y clase.
- Las estructuras de datos de combate, viaje y eventos deben modelar entidades mediante interfaces comunes (`Actor` / `PartyState`) que permitan incorporar en fases futuras **aliados, companeros, subordinados o familiares** sin reescribir el motor.
- Tanto el jugador como los NPCs y el entorno estan sujetos a **estados fisicos, estados mentales y enfermedades** que modifican atributos, tiradas y opciones de menu disponibles.

## 3. Sistema d20 Visible y Letalidad Justa
- El motor emplea mecanicas abiertas inspiradas en SRD 5.1 (`d20 + modificadores vs CD / CA`, dados poliedricos de dano `d4, d6, d8, d10, d12`). Prohibido incluir nombres, monstruos o terminos con copyright cerrado fuera del contenido abierto.
- **Transparencia obligatoria y Regla Universal de 20 y 1**: Toda tirada d20 relevante (ataque, habilidad, analisis, dialogo o salvacion) emite un evento visible detallando el valor natural del d20, los modificadores desglosados, el umbral objetivo y el grado de resultado:
  - `Exito Critico (20)` automatico siempre que salga 20 natural, sin importar la CD/CA ni penalizadores.
  - `Fallo Critico (1)` automatico siempre que salga 1 natural, sin importar la CD/CA ni bonificadores.
  - Entre `2` y `19` naturales, el resultado se compara siempre contra la CD/CA: `Exito` al igualar o superar (`total >= objetivo`) y `Fallo` al quedar por debajo.
- **Regla de Fallo Critico y Salvacion**: El azar se respeta sin trampas ocultas. Un `1` natural impone consecuencias graves inmediatas (exposicion, perdida tactica, dano colateral, agravamiento de estado), pero **nunca mata instantaneamente sin margen**: antes de la muerte definitiva el sistema debe exigir **tiradas de salvacion** (ej. salvaciones contra la muerte o contra colapso) que den oportunidad de sobrevivir con secuelas o escapar pagando un alto precio.

## 4. Multiples Vias de Resolucion (No Binarias)
- Queda prohibido disenar conflictos con una unica solucion o simples elecciones binarias A/B.
- Los escenarios y conflictos principales deben admitir multiples vias emergentes segun atributos, clase, raza, equipo, informacion previa (analisis), reputacion y estados (combate directo, emboscada, negociacion, chantaje, infiltracion, resolucion de acertijo/mecanismo, alianza temporal, traicion o retirada estrategica).

## 5. Persistencia Ironman y Cementerio
- El jugador puede guardar su partida para cerrar la sesion y retomarla despues, actualizandose el guardado de forma transaccional para impedir recargas tramposas (*save scumming*).
- Si el personaje muere tras fallar sus instancias de salvacion, la muerte es **permanente**: la partida activa se elimina/bloquea y el registro historico del aventurero se transfiere al **Cementerio de Caidos** de solo lectura.
