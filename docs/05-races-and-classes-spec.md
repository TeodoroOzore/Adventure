# Especificacion Auditada: Dano, Maestrias 5.5e, Razas (+3) y Clases (Niveles 1 a 20)

Este documento registra el diseno nivelado y auditado de los **13 tipos de dano**, el **catalogo de armas y Maestrias de Armas de D&D 5.5e (SRD 5.2)**, las **4 categorias raciales (14 razas normalizadas en `+3`)** y las **14 clases de Nivel 1 a 20**.

---

## 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e

### 1.1 Tipos de dano (13)
- **Fisicos (3)**: `SLASHING` (Cortante), `PIERCING` (Perforante), `BLUDGEONING` (Contundente).
- **Elementales y misticos (10)**: `FIRE` (Fuego), `COLD` (Frio), `LIGHTNING` (Rayo), `THUNDER` (Trueno), `POISON` (Veneno), `ACID` (Acido), `NECROTIC` (Necrotico), `RADIANT` (Radiante), `PSYCHIC` (Psiquico) y `ARCANE` (Arcano).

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
- **Monje, Paladin y Explorador**: `2` fijas desde Niv 1.
- **Chaman y Bardo**: `1` (Niv 1) -> `2` (Niv 5).
- **Brujo (`PATRON_BLADE_PACT`)**: `1` maestria en su arma de pacto.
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

## 3. Las 14 Clases Auditadas (Minimo 3 Habilidades, Competencias y Recursos Duales)

Todas las clases cuentan con al menos **3 competencias de habilidad** (`4` + `2..4` Pericias en Picaro y Bardo; `3` + `1` Pericia en Explorador), competencias granulares de armas/armaduras y funciones activas ejecutables para sus **2 recursos** de Nivel 1 a 20:
- **Marciales (`Vigor + Unico`)**: Guerrero (`Adrenalina`), Picaro (`Subterfugio`), Monje (`Ki`) y Barbaro (`Furia`).
- **Misticas (`Mana + Unico`)**: Mago (`Concentracion`), Sacerdote (`Fe`), Hechicero (`Metamagia`), Brujo (`Favor`), Convocador (`Enlace`) y Druida (`Esencia Salvaje`, con *Aspecto Menor* desde Nivel 1 y *Forma Salvaje* completa desde Nivel 3).
- **Hibridas (`Vigor + Mana`)**: Paladin (*Castigo Juramentado* y *Aura*), Explorador (*Marca del Cazador* `d6..d10`), Chaman (*Armas Imbuidas* incluyendo `Trueno` y *Totems* `1..4`) y Bardo (*Inspiracion* `d6..d12`, *Floreos* y *Polifacetico*).
