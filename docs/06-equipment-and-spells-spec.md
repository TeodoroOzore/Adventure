# Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros

Este documento formaliza el sistema espacial de **3 posiciones tacticas sin cuadricula**, las **Maestrias de Armas por familia (`templateId`)**, el **catalogo de `88` chasis con evolucion en 5 grados, reglas de manos/focos y Sintonizacion**, y el **Compendio Curado de `159` Conjuros y `19` Variantes** (con aprendizaje tematico sin preparacion diaria, reacciones, defensivos, sets exclusivos por clase y estudio externo del Mago).

---

## 1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`)

El combate prescinde de casillas o pies y opera sobre **3 bandas simetricas** (`CombatPosition` en `src/core/contracts/actor.ts`):
1. **`MELEE` (Cuerpo a Cuerpo)**: Combate cerrado de primera linea.
2. **`NEAR` (Cercano — A Distancia)**: Media distancia tactica (armas de asta, arrojadizas, pistolas, arcos cortos y conos/explosiones cercanas).
3. **`FAR` (Lejano — A Distancia)**: Larga distancia (arcos largos, ballestas pesadas, mosquetes y conjuros de largo alcance).

### 1.1 Alcance de Armas y Regla de Desventaja en Cuerpo a Cuerpo
- **Cuerpo a cuerpo estandar**: Alcanzan solo `MELEE`.
- **Armas `REACH` (`HALBERD`) y `THROWN` (`JAVELIN`, `DAGGER`, `HANDAXE`, `SPEAR`, `TRIDENT`)**: Alcanzan `MELEE` y `NEAR` sin sufrir Desventaja cuerpo a cuerpo; `REACH` evita trabazon al retirarse e intercepta avances a `MELEE`.
- **Armas `RANGED` cortas/medias (`SHORTBOW`, `LIGHT_CROSSBOW`, `HAND_CROSSBOW`, `PISTOL`)**: Alcanzan `MELEE` y `NEAR`, pero sufren **Desventaja** si el objetivo esta en `MELEE` (o si el tirador tiene un enemigo trabado en `MELEE`).
- **Armas `RANGED` largas (`LONGBOW`, `HEAVY_CROSSBOW`, `MUSKET`)**: Alcanzan `MELEE`, `NEAR` y `FAR`, sufriendo igualmente **Desventaja** cuando disparan en `MELEE`.

---

## 2. Maestrias de Armas por Familia, Eleccion Explicita y Descanso Largo

Definidas en `src/rules/damage-and-weapons/index.ts` y `src/rules/actor/index.ts`:
- **Competencia != Maestria**: Ser competente con un arma **nunca** activa su Maestria por si solo.
- **Sin autorrelleno para el jugador**: Al crear un `PROTAGONIST` o subir de nivel, las ranuras de Maestria permanecen vacias hasta que el jugador elige explicitamente que familias dominar (`defaultWeaponMasteryTemplates` se aplica solo a `NPC`s).
- **Herencia por familia (`templateId`)**: Elegir una familia (ej. `DAGGER`) otorga su Maestria a **todas las dagas del juego**, desde un chasis `BASE` hasta un artefacto `LEGENDARY`.
- **Cambio tras Descanso Largo (`8h` / Trance `4h`)**: Al completar `LONG_REST`, el personaje puede reemplazar `1` familia de arma dominada por otra competente (`retrainWeaponMastery`).
- **Adaptacion espacial de Maestrias**:
  - `PUSH`: Desplaza al enemigo `1` banda hacia atras (`MELEE -> NEAR`, `NEAR -> FAR`).
  - `SLOW`: Bloquea el cambio normal de banda del objetivo en su siguiente turno (`slowedPositionLock`), salvo que gaste su Accion Principal completa o un conjuro de reposicionamiento.
  - `CLEAVE`: Ejecuta el barrido secundario contra otro enemigo en `MELEE`.

---

## 3. Catalogo de `88` Chasis, Reglas de Manos/Focos, Evolucion en 5 Grados y Sintonizacion (`Max 3`)

- **`88` Chasis base**: `27` armas + `5` canalizadores `FOCUS` (`ARCANE_ORB`, `GRIMOIRE_FOCUS`, `RELIQUARY_SYMBOL`, `TOTEMIC_FETISH`, `BARDIC_INSTRUMENT`) + `16` armaduras + `3` escudos + `21` piezas de indumentaria/joyeria + `6` herramientas + `10` consumibles.
- **Invariantes de Manos, Bastones, Foco Unico y Doble Arma**:
  - `QUARTERSTAFF` (`ARCANE_FOCUS_STAFF`) es estrictamente **`TWO_HANDED` (`1d8 BLUDGEONING`)** y recibe `spellDcBonus` / `bonusManaMax` al evolucionar.
  - **Prohibicion de Doble Foco**: Ningun personaje puede equipar dos canalizadores/bastones simultaneamente en `mainHand` y `offHand`; el bono total de equipo a CD/ataque de conjuro tiene tope duro de **`+3`**.
  - **Distincion de Doble Arma (`AMBIDEXTROUS_DUAL_WEAPON_CLASSES`)**: Solo `WARRIOR`, `ROGUE`, `BARBARIAN`, `MONK`, `RANGER`, `BARD` y `SHAMAN` pueden empuñar dos armas a la vez (`mainHand + offHand`); bloqueado en `MAGE`, `PRIEST`, `SORCERER`, `WARLOCK`, `SUMMONER`, `DRUID` y `PALADIN`.
  - **Tabu Organico del Druida**: `DRUID` rechaza armaduras y escudos fabricados con metales forjados (`IRON`, `COMMON_STEEL`, `DEEPFORGE_STEEL`), empleando cuero, madera, hueso o escama endurecida.
- **5 Grados**: `BASE` -> `ADVANCED` (materiales raros no magicos) -> `MAGIC` (elemental/mistico, sin Sintonizacion) -> `EPIC` (nombre propio, exige Sintonizacion `1h`) -> `LEGENDARY` (existencia unica `1/1` por semilla `uniqueWorldKey` + historia `loreHistoryKey`, exige Sintonizacion `1h`, maximo `3` objetos sintonizados por personaje).

---

## 4. Compendio Curado de `159` Conjuros, `19` Variantes, Concentracion y Aprendizaje Tematico

Implementado en `src/rules/spells/spell-catalog.ts` (`18` Rango `0`, `38` Rango `I`, `34` Rango `II`, `30` Rango `III`, `22` Rango `IV` y `17` Rango `V` + `19` Variantes, incluyendo cobertura completa de `POISON` en Rangos I-V y `14` entidades vinculadas del Convocador):

### 4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento
- **Cero Conjuros Numerados de `0 Mana` Pasivos**: Ningun conjuro de Rango `I..V` (incluidos Rituales y maestrias de nivel alto) cuesta `0 Mana` de forma pasiva (piso minimo `>= 1 Mana`). Unicamente gastar **`ERUDITION` (`Erudicion`)** del Mago en un conjuro nativo puede reducir su costo efectivo hasta `0 Mana`.
- **Concentracion Activa (`activeConcentrationSpellId`)**: Solo puede mantenerse `1` conjuro de concentracion activo; recibir dano exige salvacion de `CON` (`CD = max(10, floor(dano / 2))`), y caer en `AGONY` (`0 PG`) la rompe al instante. Las invocaciones del `SUMMONER` se sostienen mediante reserva de `BOND` sin ocupar `activeConcentrationSpellId`.
- **Cero Preparacion Diaria + Adquisicion Tematica**: No existe menu de preparacion matutina; todo conjuro en `knownSpellIds` esta listo para lanzarse, sujeto a cupos por clase/nivel (`getSpellLearningQuotaAtLevel`) y compuertas tematicas (`1h * rango` de tesis en `MAGE`, `1h` de ensayo en `BARD`, `2h * rango` de vinculacion en `SUMMONER`).
- **Desventaja espacial y Movimiento libre**: Los ataques de conjuro a distancia (`SHORT_NEAR` / `LONG_FAR`) sufren **Desventaja** en `MELEE`, mientras `ALL_BANDS`, `SELF` y `MELEE_TOUCH` no la sufren. Conjuros de reposicionamiento desplazan `1` o `2` bandas ignorando `SLOW` y trabazon.

### 4.2 Sets Exclusivos de las 10 Clases y Regla del Mago (Plan A + Plan C)
- **Sets Exclusivos (`exclusiveToClass`)**: Cada una de las `10` clases con Mana posee al menos `4` conjuros exclusivos inaccesibles por subida de nivel para cualquier otra clase (incluyendo *Secretos Magicos* del Bardo, acotados a `2` conjuros compartidos en Niv 10 y `4` en Niv 14 `<= Rango III`).
- **Excepcion Erudita del Mago (Plan A + Plan C combinado)**:
  - Mediante `STUDY_MAGE_EXTERNAL_SPELL`, solo el **`MAGE`** puede estudiar pergaminos, codices o reliquias hallados en el mundo para memorizar **cualquier conjuro de cualquier clase** (incluidos los exclusivos), invirtiendo `2h * max(1, rango)` y superando `Conocimiento Arcano` (`CD = 12 + 2 * rango`).
  - **Costo aumentado y cero sinergia de Erudicion**: Al lanzar un conjuro que no pertenece a la lista nativa de `MAGE`:
    1. Paga un **sobrecosto de Mana** (`+1 Mana` en Rangos `0..II`, incluso en trucos; `+2 Mana` en Rangos `III..V`).
    2. **No aporta carga a `ERUDITION`** ni permite gastar `ERUDITION` para reducir Mana o subir CD, y los conjuros exclusivos de `WARLOCK` permanecen siempre en Grado `1` de evolucion.
    3. Si el conjuro exige `Enlace` (`bondReserveCost`), bloquea `bondReserveCost * 5` de Mana maximo mientras dure la invocacion.
  - **Rango `V` bloqueado por mision**: Todos los conjuros de Rango `V` exigen desbloqueo previo via `QUEST_OR_FACTION_REWARD`.
