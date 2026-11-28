# Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros

Este documento formaliza el sistema espacial de **3 posiciones tacticas sin cuadricula**, las **Maestrias de Armas por familia (`templateId`)**, el **catalogo de `87` chasis con evolucion en 5 grados y Sintonizacion**, y el **Compendio Curado de `136` Conjuros** (con reacciones, defensivos, sets exclusivos por clase y estudio externo del Mago).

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

## 3. Catalogo de `87` Chasis, Evolucion en 5 Grados y Sintonizacion (`Max 3`)

- **`87` Chasis base**: `27` armas + `4` canalizadores `FOCUS` + `16` armaduras + `3` escudos + `21` piezas de indumentaria/joyeria + `6` herramientas + `10` consumibles.
- **5 Grados**: `BASE` -> `ADVANCED` (materiales raros no magicos) -> `MAGIC` (elemental/mistico, sin Sintonizacion) -> `EPIC` (nombre propio, exige Sintonizacion `1h`) -> `LEGENDARY` (existencia unica `1/1` por semilla `uniqueWorldKey` + historia `loreHistoryKey`, exige Sintonizacion `1h`, maximo `3` objetos sintonizados por personaje).

---

## 4. Compendio Curado de `136` Conjuros, Sets Exclusivos y Estudio del Mago

Implementado en `src/rules/spells/index.ts` (`18` Rango `0`, `30` Rango `I`, `28` Rango `II`, `26` Rango `III`, `18` Rango `IV` y `16` Rango `V` + `18` Variantes):

### 4.1 Posicionamiento, Movimiento Libre, Reacciones y Defensivos
- **Desventaja espacial**: Los trucos y ataques de conjuro a distancia (`SHORT_NEAR` / `LONG_FAR`) sufren **Desventaja** en `MELEE`; en cambio, los conjuros que afectan a **todas las posiciones (`ALL_BANDS`)**, `SELF` o `MELEE_TOUCH` **no sufren Desventaja**.
- **Conjuros de movimiento libre**: Conjuros como *Paso Brumoso*, *Zancada de Cefiro*, *Paso Reflejo Brumoso* o *Balada del Paso Veloz* desplazan `1` banda gratis ignorando trabazon y `SLOW`; *Puerta Dimensional*, *Permuta de Umbral* o *Senda de las Raices Antiguas* desplazan libremente hasta `2` bandas (`MELEE <-> FAR`).
- **Conjuros de Reaccion (`REACTION`) y Defensivos**: Incluye `11` conjuros de Reaccion con disparador explicito (`ARCANE_AEGIS`, `ABSORB_ELEMENTS`, `FEATHER_DESCENT`, `HELLFIRE_REBUKE`, `OATH_INTERCEPTION_AEGIS`, `DISTRACTING_GLINT`, `TETHER_AEGIS_TRANSFER`, `REACTIVE_ESSENCE_SHIELD`, `MIST_REFLEX_STEP`, `ANCESTRAL_INTERVENTION`, `COUNTER_WEAVE`, `ARCANE_COUNTER_AEGIS`) y mas de `35` resguardos defensivos.

### 4.2 Sets Exclusivos de las 10 Clases y Regla del Mago (Plan A + Plan C)
- **Sets Exclusivos (`exclusiveToClass`)**: Cada una de las `10` clases con Mana (`MAGE`, `PRIEST`, `SORCERER`, `WARLOCK`, `SUMMONER`, `DRUID`, `PALADIN`, `RANGER`, `SHAMAN`, `BARD`) posee al menos `4` conjuros exclusivos inaccesibles por subida de nivel para cualquier otra clase (incluyendo *Secretos Magicos* del Bardo, que solo toma conjuros compartidos `<= Rango III`).
- **Excepcion Erudita del Mago (Plan A + Plan C combinado)**:
  - Mediante `STUDY_MAGE_EXTERNAL_SPELL`, solo el **`MAGE`** puede estudiar pergaminos, codices o reliquias hallados en el mundo para memorizar **cualquier conjuro de cualquier clase** (incluidos los exclusivos), invirtiendo `2h * max(1, rango)` y superando `Conocimiento Arcano` (`CD = 12 + 2 * rango`).
  - **Costo aumentado y cero sinergia de Concentracion**: Al lanzar un conjuro que no pertenece a la lista nativa de `MAGE`:
    1. Paga un **sobrecosto de Mana** (`+1 Mana` en Rangos `0..II`, incluso en trucos; `+2 Mana` en Rangos `III..V`).
    2. **No aporta carga a `CONCENTRATION`** ni permite gastar `CONCENTRATION` para reducir Mana o subir CD.
    3. No recibe jamas el lanzamiento gratuito de Nivel 20 (`0 Mana`), y si el conjuro exige `Enlace` (`bondReserveCost`), bloquea `bondReserveCost * 5` de Mana maximo mientras dure la invocacion.
  - **Rango `V` bloqueado por mision**: Los `16` conjuros de Rango `V` exigen siempre desbloqueo previo via `QUEST_OR_FACTION_REWARD`.
