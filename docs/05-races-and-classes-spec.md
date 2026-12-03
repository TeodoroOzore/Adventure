# Especificacion Auditada: Dano, Maestrias 5.5e, Razas (+3) y Clases (Niveles 1 a 20)

Este documento registra el diseno nivelado y auditado de los **13 tipos de dano**, el **catalogo de armas y Maestrias de Armas de D&D 5.5e (SRD 5.2)**, las **4 categorias raciales (14 razas normalizadas en `+3`)** y las **14 clases de Nivel 1 a 20**.

---

## 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e

### 1.1 Tipos de dano (13)
- **Fisicos (3)**: `SLASHING` (Cortante), `PIERCING` (Perforante), `BLUDGEONING` (Contundente).
- **Elementales y misticos (10)**: `FIRE` (Fuego), `COLD` (Frio), `LIGHTNING` (Rayo), `THUNDER` (Trueno), `POISON` (Veneno), `ACID` (Acido), `NECROTIC` (Necrotico), `RADIANT` (Sagrado), `PSYCHIC` (Psiquico) y `ARCANE` (Arcano).

### 1.2 Categorias y Propiedades de Armas
- **Categorias de competencia (`WeaponCategory`)**: `SIMPLE_MELEE`, `SIMPLE_RANGED`, `MARTIAL_MELEE`, `MARTIAL_RANGED`, `ARCANE_FOCUS_STAFF` y `NATURAL`.
- **Propiedades (`WeaponProperty`)**: `LIGHT`, `FINESSE`, `HEAVY`, `TWO_HANDED`, `VERSATILE`, `REACH`, `THROWN`, `RANGED`.

### 1.3 Las 8 Maestrias de Armas de D&D 5.5e (`WeaponMasteryId`)
1. **`CLEAVE` (Hendidura)**: Al impactar cuerpo a cuerpo, habilita un ataque adicional inmediato contra un segundo enemigo cercano (solo dado de arma).
2. **`GRAZE` (Roce)**: Si el ataque falla (excepto `1` natural), inflige dano garantizado igual al modificador de atributo de ataque.
3. **`NICK` (Muesca)**: Integra el ataque adicional de arma secundaria ligera dentro de la misma accion principal (`1/ronda`).
4. **`PUSH` (Empujon)**: Desplaza hacia atras al objetivo impactado rompiendo trabazon cuerpo a cuerpo.
5. **`SAP` (Socavar)**: El objetivo impactado sufre **Desventaja** en su siguiente tirada de ataque.
6. **`SLOW` (Ralentizar)**: Penaliza la movilidad, huida y persecucion del objetivo impactado.
7. **`TOPPLE` (Derribo)**: Exige salvacion de `CON` (`CD = 8 + mod ataque + competencia`); si falla, aplica la condicion fisica **`PRONE` (Derribado)**.
8. **`VEX` (Hostigar)**: Otorga **Ventaja** en tu siguiente tirada de ataque contra ese mismo objetivo.

### 1.4 Distribucion de Maestrias por Clase y Dote
- **Guerrero**: `3` (Niv 1) -> `4` (Niv 4) -> `5` (Niv 10) -> `6` (Niv 16) + **Maestro Tactico** en Niv 9 (sustituir la maestria de un golpe por `PUSH`, `SAP` o `SLOW`).
- **Barbaro**: `2` (Niv 1) -> `3` (Niv 4) -> `4` (Niv 10).
- **Picaro**: `2` (Niv 1) -> `3` (Niv 10).
- **Paladin y Explorador**: `2` (Niv 1) -> `3` (Niv 9).
- **Monje**: `2` fijas desde Niv 1.
- **Chaman y Bardo**: `1` (Niv 1) -> `2` (Niv 5).
- **Brujo (`PACT_BLADE`, Niv 3+)**: `1` maestria en su hoja simple de pacto (`DAGGER`, `SICKLE`, `HANDAXE`, `SPEAR`).
- **Dote `WEAPON_MASTER` (Maestro de Armas)**: `+1 FUE` y `+1` ranura de Maestria de Arma para cualquier clase competente con el arma elegida.

---

## 2. Las 14 Razas Auditadas (Presupuesto Universal Exacto de `+3` Atributos)

Todas las razas otorgan exactamente **`+3` puntos totales de atributo** (sin superar `+2` en un mismo atributo inicial) y al menos `1` competencia de habilidad:

### 2.1 Categoria `HUME` (`+1/+1` en 2 atributos distintos + `Voluntad Inquebrantable` `+2` salv. mental)
- **Humano (`HUMAN`)**: `+1` tercer atributo distinto (`+1/+1/+1`), `+1` competencia de habilidad libre, **Aprendizaje Rapido (`+10% XP`)** y **Pragmatismo** (`+2` negociar contratos).
- **Enano (`DWARF`)**: `CON +1` (`+3` total con Hume), competencia en `Historia`, **Maestria en Armadura Pesada** (`-2` puntos de Carga en armadura pesada equipada), **Resistencia a Veneno**, **Vision en la Oscuridad** y `+2` comerciar.
- **Goliat (`GOLIATH`)**: `FUE +1` (`+3` total con Hume), competencia en `Atletismo`, **Complexion Colosal** (`+6` Carga, `+1 PG/nivel`, Resistencia a Frio) y **Presencia Titanica** (`+2` Atletismo/Intimidacion; `-2` Sigilo angosto).
- **Gnomo (`GNOME`)**: `INT +1` (`+3` total con Hume), competencia en `Investigacion`, `-1` Carga, **Astucia Gnomica** (Ventaja `INT/SAB/CAR` contra magia), **Vision en Penumbra** y **Mente Analitica** (`+2` Investigacion).

### 2.2 Categoria `ELF` (Trance `4h`, Vision en Penumbra, `+2` contra encantamiento e inmunidad a sueno magico)
- **Alto Elfo**: `INT +2, SAB o CAR +1`, competencia `Arcanos`, `+10% Mana`, resistencia `Arcano/Psiquico`, `+2` Arcanos/Historia y `+1` diplomacia formal.
- **Elfo Oscuro**: `DES +2, CAR +1`, competencia `Sigilo`, Vision en la Oscuridad Superior, resistencia `Necrotico/Veneno` (`-1` Percepcion bajo sol directo) y `+2` Sigilo/Engano.
- **Elfo Silvano**: `DES +2, SAB +1`, competencia `Supervivencia`, **`+1` Iniciativa**, `-20%` tiempo en bosques, ocultarse en follaje y `+2` Supervivencia/Percepcion.
- **Elfo Oceanico**: `CON +2, DES +1`, competencia `Atletismo`, Anfibio, Vision Marina, Resistencia a Frio, **`+2` contra Agotamiento/clima** y `+2` Atletismo/puertos.

### 2.3 Categoria `ORCUS` (Vision en la Oscuridad, `+10% Vigor` y `+2` contra Miedo/Sangrado)
- **Orco**: `FUE +2, CON +1`, competencia `Intimidacion`, `+3` Carga, **Aguante Implacable** (`1/descanso largo` queda a `1 PG` en lugar de `Agonia`) y `+2` Intimidacion.
- **Troll**: `CON +2, DES +1`, competencia `Percepcion`, `+2` Carga, Trance, `+1` Iniciativa, **Regeneracion Sanguinea** (`+PG` en descanso corto y `1 PG/minuto` fuera de combate **hasta el `50%` de sus PG maximos**, pausada por `Quemado` o Fuego/Acido) y `+2` Percepcion/Supervivencia.
- **Goblin**: `DES +2, INT +1`, competencia `Sigilo`, `-1` Carga, `+2` Iniciativa, destrabarse libre, `+1 CA` vs oportunidad/proyectiles y `+2` Sigilo/Juego de Manos/mercado negro.

### 2.4 Categoria `FERAL` (Vision en Penumbra, `+2` anti-emboscadas y Armas Naturales `1d6`)
- **Saurio**: `CON +2, FUE +1`, competencia `Supervivencia`, `CA 13 + DES`, `+2` Carga, Mordida `1d6` perforante, `15 min` bajo agua, `+2` contra Miedo (`-1` Iniciativa si `Congelado`) y `+2` Supervivencia/Naturaleza.
- **Ratosh**: `DES +2, INT +1`, competencia `Juego de Manos`, Vision en la Oscuridad, `+3` contra Enfermedades, Resistencia a Veneno y `+2` Juego de Manos/Sigilo/tuneles.
- **Galik**: `DES +2, CAR +1`, competencia `Acrobacias`, `+2` Iniciativa, Garras `1d6` cortante fina, mitad de dano por caida y `+2` Acrobacias/Sigilo, `+1` Persuasion/Engano.

---

## 3. Las 14 Clases Auditadas (Cero Subclases, Cero Niveles Muertos, 87 Tecnicas y 6 Vectores de Mundo)

Todas las 14 clases prescinden de subclases rigidas en Nivel 1 (`subclassChoicesAtLevelOne: []`), integrando sus doctrinas, polaridades, pactos, enlaces y juramentos dentro de una progresion completa de **Nivel 1 a 20 sin niveles muertos**, con Capstone de atributo a tope `22` (`24` en Barbaro), `87` tecnicas activas deterministas y perfiles completos en los **6 Vectores de Interaccion con el Mundo** (`GUILD_CONTRACTS`, `PREP_AND_ANALYSIS`, `TRAVEL_AND_CAMP`, `EXPLORATION_AND_INFILTRATION`, `SOCIAL_AND_FACTIONS`, `CLASS_OBLIGATIONS_AND_REPUTATION`):

### 3.1 Economia Global Anti-Fugas (Plan V1 + Plan M1 + Descanso Corto)
- **Plan V1 de Vigor**: Marciales `6 + 2*nivel + mod CON + min(8, equip)`; Hibridas `4 + nivel + mod CON + min(8, equip)`.
- **Plan M1 de Mana**: Misticas `4 + 4*nivel + modCast + min(12, equip)`; Hibridas `2 + 2*nivel + modCast + min(8, equip)`.
- **Descanso Corto (`1h`)**: Exige gastar `>= 1` Dado de Golpe (`hitDiceToSpend >= 1`). Recupera `40%` Vigor (`55%` Guerrero Niv 7+), `20%` Mana (`35%` Mago en su primer Descanso Corto por ciclo; `35%` Mana + `+1 Favor` en Brujo Niv 2+), y `50%` en Subterfugio, Ki, Fe, Metamagia, Enlace y Esencia Salvaje.

### 3.2 Los 3 Bloques Simetricos de Clases
- **Marciales (`VIGOR` + Recurso Exclusivo, `37` Tecnicas)**:
  - **Guerrero (`ADRENALINE`)**: 5 Doctrinas Adaptativas por equipo equipado, Oleada de Accion, Indomable, Rompeconjuros y 4 ataques al Niv 20 (`critico 19-20`).
  - **Picaro (`SUBTERFUGE`)**: Pericia `2 -> 4`, Ataque Furtivo `1d6..10d6`, Golpe Astuto/taimado, Toxina Veloz, Evasion y Talento Fiable.
  - **Monje (`KI`)**: Artes Marciales `d6..d12`, Rafaga de Ki (`2 -> 3` golpes), Desviar Ataques, Golpe Aturdidor, Voluntad de Diamante (6 salvaciones) y Palma Vibrante.
  - **Barbaro (`FURY`)**: Furia de Sangre (`50%` resistencia fisica + elemental totemica en Niv 6), Ataque Temerario, Golpe Brutal `1d10..3d10` y Campeon Primigenio (`FUE/CON 24`).
- **Misticas (`MANA` + Recurso Exclusivo, `22` Tecnicas)**:
  - **Mago (`ERUDITION` — Erudicion)**: Grimorio ilimitado por pergaminos (`1h * rango` de tesis), descuento de Mana (`-2 Mana/pto`, unica via legal a `0 Mana`) o aumento de CD (`+1..+2`), Calculo de Presagio y Sobrecanalizar.
  - **Sacerdote (`FAITH`)**: Culto de la Llama Eterna (polaridad *Llama Viva* `RADIANT` y *Ceniza Sacra* `NECROTIC`), postura puramente defensiva (armas simples + escudo), conjuros exclusivos con compuerta de `1 Fe` y accion `PRIEST_PRAYER` (`3` bendiciones deterministas).
  - **Hechicero (`METAMAGIC`)**: Sintonizacion con los **4 Elementos Naturales (`FIRE`, `LIGHTNING`, `POISON`, `COLD`)**, Resiliencia Primordial (`CA 13 + DES` y `+1 PG/nivel`), `8` Metamagias y Fuente de Magia con friccion asimetrica.
  - **Brujo (`FAVOR`)**: Repertorio compacto (`max 8` conjuros numerados + `ARCANE_DISCHARGE`), **Evolucion Exclusiva en 3 Grados**, `8` Invocaciones Ocultas y **Hoja de Pacto (`PACT_BLADE`)** sobre hojas simples (`DAGGER`, `SICKLE`, `HANDAXE`, `SPEAR`).
  - **Convocador (`BOND`)**: `14` Entidades Vinculadas (`2h * rango`: Elementales con `50%` replicacion de conjuros, Criaturas fisicas/mundo y Constructos/Golems runicos de roca/obsidiana/magnetita), `14` Sobrecargas unicas por entidad, `5` Simbiosis sensoriales y `4` conjuros ofensivos de enlace.
  - **Druida (`WILD_ESSENCE`)**: Tabu organico contra armaduras/escudos de metal forjado, `9` Formas Salvajes deterministas (`Aspectos Menores` desde Niv 1 y bestias completas desde Niv 3 con golpes `SAB` y multiataque en Niv 5) y conjuracion en forma bestial en Niv 13+.
- **Hibridas (Simetria `2x2`: `VIGOR + MANA` en Paladin/Explorador y `MANA + VIGOR` en Chaman/Bardo, Rango Maximo III, `28` Tecnicas)**:
  - **Paladin (`VIGOR` + `MANA`)**: Dualidad de la Llama Sagrada (`SACRED_FLAME` con pasivas defensivas/proteccion vs `ASHEN_PYRE` con pasivas ofensivas/punicion, y eleccion libre entre `RADIANT` y `NECROTIC` en activas), *Castigo Juramentado* acotado por rango (`1d6` Nv 1 -> `2d8/3d8/4d8`, `max 1/turno`), *Imposicion de Manos* con cupo de Descanso Largo, postura sin doble arma ni arqueria marcial, y *Auras de Presencia/Coraje*.
  - **Explorador (`VIGOR` + `MANA`)**: Facultad de **Doma de Bestias Vivas en el Mundo** (`max 1` activa en 3 familias fisicas `FEROCIOUS` / `COLOSSAL` / `CUNNING`, evolucion real por `XP` en 4 etapas y liberacion o establo en Residencia del Gremio), *Marca del Cazador* `d6..d10` desde Nv 1 (sin concentracion desde Nv 6), *Cepo de Caza*, paridad Arco/Mosquete vs Doble Hoja y `WIS` competente en Nv 15.
  - **Chaman (`MANA` + `VIGOR`)**: Mago elemental de combate directo con *Armas Imbuidas* (`FIRE`, `COLD`, `LIGHTNING`, `THUNDER`, `POISON` usando `WIS`), *Golpe Ancestral* con rebote/segundo impacto reducido en doble arma, **`6` Totems** con pulso inmediato al colocar + pasiva persistente (`Pulso Terraneo`, `Conductor de Tormenta` con Campo Estatico entre bandas, `Hogar de Brasas`, `Vigilia Ancestral`, `Bruma de Marea` y `Miasma Putrefacto` de Veneno/`ROT`), *Renacimiento Ancestral* y *Trance Espiritual* (`4h`, bloqueado por `STRESSED`).
  - **Bardo (`MANA` + `VIGOR`)**: *Inspiracion* persistente `d6..d12`, `3` *Floreos de Espada* (`DEFENSIVE`, `SLASHING`, `MOBILE`, con *Floreo Maestro `1d6` gratis* desde Nv 14), *Cancion de Descanso* (`-1 STRESSED`), *Contracanto*, *Lengua de Plata* (`2..7 -> 8` preservando el `1` natural), `BARDIC_INSTRUMENT`, ensayo musical de `1h` y *Secretos Magicos* acotados (`2` en Nv 10, `4` en Nv 14).
