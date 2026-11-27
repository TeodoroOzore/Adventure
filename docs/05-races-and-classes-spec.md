# Especificacion de Razas, Recursos Duales y Clases (Niveles 1 a 20)

Este documento recoge el diseno cerrado de las **4 categorias raciales (14 razas)**, el **sistema simetrico de 2 recursos por clase**, los **tipos de dano y competencias** y la **progresion mecanica de Nivel 1 a 20** de las **14 clases**.

---

## 1. Tipos de Dano y Acciones Base

- **Tipos de dano formalizados**:
  - Fisicos: `SLASHING` (Cortante), `PIERCING` (Perforante), `BLUDGEONING` (Contundente).
  - Elementales y misticos: `FIRE` (Fuego), `COLD` (Frio), `LIGHTNING` (Rayo), `POISON` (Veneno), `ACID` (Acido), `NECROTIC` (Necrotico), `RADIANT` (Radiante), `PSYCHIC` (Psiquico) y `ARCANE` (Arcano).
- **Costo de acciones simples**: Atacar de forma basica, defenderse, desplazarse o realizar pruebas de habilidad consume **Tiempo** en el `WorldClock` (mas consumibles fisicos cuando la accion lo requiere, como encender una antorcha).

---

## 2. Distintivos Raciales (4 Categorias, 14 Razas)

### 2.1 Categoria `HUME`
- **Rasgo comun de categoria**: Adaptabilidad a todo bioma y clima, **`+1` en dos atributos distintos a eleccion** (acumulable con los bonos de cada subraza) y **Voluntad Inquebrantable** (`+2` en tiradas de salvacion contra estados mentales).
- **Humano (`HUMAN`)**: `+1` competencia de habilidad adicional a eleccion, **Aprendizaje Rapido** (`+2%` de experiencia adicional de todas las fuentes) y **Pragmatismo** (`+2` al negociar contratos en gremios y ciudades).
- **Enano (`DWARF`)**: `CON +2, SAB +1`, **Resistencia a Veneno**, **Vision en la Oscuridad** y `+2` al comerciar.
- **Goliat (`GOLIATH`)**: `FUE +1, CON +1`, **Complexion Colosal** (`+6` Carga maxima, `+1 PG/nivel`, Resistencia a Frio) y **Presencia Titanica** (`+2` Atletismo e Intimidacion fisica; `-2` Sigilo en espacios angostos).
- **Gnomo (`GNOME`)**: `INT +2, DES +1` (`-1` Carga), **Astucia Gnomica** (Ventaja en salvaciones `INT/SAB/CAR` contra magia), **Vision en Penumbra** y **Mente Analitica** (`+2` investigar mecanismos, cerraduras y reliquias arcanas).

### 2.2 Categoria `ELF` (Elfos)
- **Rasgo comun de categoria**: **Trance Elfico** (`4h` equivalen a `8h` de descanso largo), **Vision en Penumbra** y **Linaje Feerico** (`+2` salvaciones contra encantamiento/control mental e inmunidad a sueno magico).
- **Alto Elfo (`HIGH_ELF`)**: `INT +2`, `+1` a eleccion entre `SAB` o `CAR`, **Reserva Arcana** (`+10%` Mana maximo, min. `+1`), resistencia a dano Arcano/Psiquico y **Erudicion Milenaria** (`+2` Conocimiento Arcano e Historia, `+1` diplomacia formal).
- **Elfo Oscuro (`DARK_ELF`)**: `DES +2, CAR +1`, **Vision en la Oscuridad Superior**, resistencia a dano Necrotico y Veneno (`-1` Percepcion visual bajo luz solar directa despejada) e **Intriga Umbria** (`+2` Sigilo y Engano).
- **Elfo Silvano (`SYLVAN_ELF`)**: `DES +2, SAB +1`, **Paso Silvestre** (menor tiempo de viaje en bosques/espesura y ocultarse tras follaje o lluvia) y **Cazador del Bosque Antiguo** (`+2` Supervivencia y Percepcion en exteriores).
- **Elfo Oceanico (`OCEANIC_ELF`)**: `CON +2, DES +1`, **Anfibio Abisal** (respiracion acuatica, nado libre y Resistencia a Frio), **Vision en Oscuridad Marina** y **Navegante de las Mareas** (`+2` Atletismo acuatico, orientacion costera y trato en puertos).

### 2.3 Categoria `ORCUS`
- **Rasgo comun de categoria**: **Sangre Indomita** (Vision en la Oscuridad, `+10%` Vigor maximo base min. `+1` e **Instinto Feroz**: `+2` en salvaciones contra Miedo/`Conmocionado` y `Sangrado`).
- **Orco (`ORC`)**: `FUE +2, CON +1`, **Aguante Implacable** (`+3` Carga maxima y `1 vez por descanso largo` queda en `1 PG` en lugar de caer en `Agonia`) y **Ley del Mas Fuerte** (`+2` Intimidacion).
- **Troll (`TROLL`)**: `CON +2, DES +1`, **Regeneracion Sanguinea** (`+2` Carga, recupera PG extra = `nivel + mod CON` en descansos cortos/trances y regenera `1 PG/minuto` fuera de combate salvo si esta `Quemado` o recibio Fuego/Acido reciente), soporte de Trance y **Cazador Tribal** (`+2` Percepcion y Supervivencia de rastreo, `+1` Iniciativa).
- **Goblin (`GOBLIN`)**: `DES +2, INT +1` (`-1` Carga), **Escurridizo** (`+2` Iniciativa, sin penalizacion al huir/destrabarse y `+1 CA` contra ataques de oportunidad o proyectiles) e **Ingenio Carronero** (`+2` Sigilo, Juego de Manos, hallar botin oculto y mercado negro).

### 2.4 Categoria `FERAL`
- **Rasgo comun de categoria**: **Instinto Primigenio y Armas Naturales** (Vision en Penumbra, `+2` en Percepcion contra emboscadas u objetivos ocultos y ataques desarmados naturales competentes de `1d6` fisico con `FUE` o `DES`).
- **Saurio (`SAURIAN`)**: `CON +2, FUE +1`, **Piel Escamosa y Sangre Fria** (`CA natural 13 + DES` sin armadura/con ropa, `+2` Carga, Mordida `1d6 + FUE` perforante, aguanta respiracion `15 min`, `+2` contra Miedo; `-1` Iniciativa si esta `Congelado`) y **Depredador de Pantano** (`+2` Supervivencia y Naturaleza).
- **Ratosh (`RATOSH`)**: `DES +2, INT +1`, **Resiliencia de Cloaca** (`+3` en salvaciones contra Enfermedades, Resistencia a Veneno y Vision en la Oscuridad) y **Sentido de Tuneles** (`+2` Juego de Manos, Sigilo urbano/subterraneo, detectar pasadizos/venenos y bajos fondos).
- **Galik (`GALIK`)**: `DES +2, CAR +1`, **Reflejos Felinos y Garras** (`+2` Iniciativa, Garras `1d6 + DES` cortante fina, mitad de dano por caida y siempre cae de pie) y **Acechador Nocturno** (`+2` Acrobacias y Sigilo silencioso, `+1` Persuasion/Engano).

---

## 3. Arquitectura Simetrica de 2 Recursos por Clase

Toda clase posee exactamente **dos recursos**:
1. **Clases Marciales (`Guerrero, Picaro, Monje, Barbaro`)**:
   - Recurso primario: **`Vigor`** = `10 + (Nivel * 4) + (2 * mod CON)`. Recupera `+50%` en descanso corto (`1h`), `100%` en descanso largo (`8h`/trance `4h`) y `+mod CON (min. 1)` al cerrar un combate.
   - Recurso secundario unico: `Adrenalina`, `Subterfugio`, `Ki` o `Furia`.
2. **Clases Misticas (`Mago, Sacerdote, Hechicero, Brujo, Convocador, Druida`)**:
   - Recurso primario: **`Mana`** = `10 + (Nivel * 5) + (2 * mod Atributo Magico)`. Recupera `+25% (min. Nivel)` en descanso corto (`1h`), `100%` en descanso largo (`8h`/trance `4h`). Los **Rituales (`1h`)** cuestan `50%` menos Mana fuera de combate.
   - Recurso secundario unico: `Concentracion`, `Fe`, `Metamagia`, `Favor`, `Enlace` o `Esencia Salvaje`.
3. **Clases Hibridas (`Paladin, Explorador, Chaman, Bardo`)**:
   - Recurso primario: **`Vigor`** = `6 + (Nivel * 2) + mod CON`.
   - Recurso secundario: **`Mana`** = `6 + (Nivel * 3) + mod Atributo Magico`.

---

## 4. Sintesis de las 14 Clases (Niveles 1 a 20)

- **Progresion comun**: Curva de XP `1..20`; eleccion de **Mejora de Atributo (`+2` o `+1/+1`) o Dote** en niveles `4, 8, 12, 16 y 19`; Trucos a voluntad (`0 Mana`, escalan en `5, 11, 17`); Conjuros de Rango `I..V` en Misticos (`1, 5, 9, 13, 17`) y Rango `I..III` en Hibridos (`2, 7, 13`).
- **Marciales**:
  1. **Guerrero (`Vigor + Adrenalina`)**: Acumula `Adrenalina` en combate al impactar/recibir dano/critico para *Oleada de Accion*, *Indomito*, *Ejecucion* y purgar paralisis/miedo. Escala hasta `4` ataques, critico `19-20` y regeneracion bajo 50% PG en Nivel 20.
  2. **Picaro (`Vigor + Subterfugio`)**: Recarga `Subterfugio` en descanso corto y al impactar con Ventaja o esquivar ataques; habilita *Finta Sucia* (*Ataque Furtivo* `1d6..10d6`), toxinas y humo, con *Pericia*, *Evasion*, *Talento Fiable* (min. `10` en dado `2..9`) y *Golpe Maestro*.
  3. **Monje (`Vigor + Ki`)**: Recarga `Ki` en `1h`/trance y convierte `Vigor -> Ki` meditando `1 ronda (6s)`. Escala Artes Marciales `1d4..1d12`, *Golpe Paralizante*, *Alma de Diamante* (6 salvaciones) y tope `22` en `DES/SAB`.
  4. **Barbaro (`Vigor + Furia`)**: Acumula `Furia` (`0..10`) al herir, ser herido o bajar del 50% PG; con `>= 3` activa *Estado de Furia* (`50%` resistencia fisica, bono de dano, ventaja `FUE`), *Critico Brutal*, *Furia Implacable* y tope `24` en `FUE/CON`.
- **Misticas**:
  5. **Mago (`Mana + Concentracion`)**: Carga `Concentracion` lanzando trucos o analizando enemigos y la gasta al lanzar hechizos nivelados para reducir su costo de Mana o elevar su CD puntual; *Grimorio*, *Contrahechizo*, *Resistencia Arcana* y tope `22` en `INT`.
  6. **Sacerdote (`Mana + Fe`)**: Acumula `Fe` con oracion y actos acordes a su dogma gris para *Canalizar Dogma*, purgar enfermedades/estados, levantar aliados en `Agonia`, *Custodia Vital* e *Intervencion* garantizada en Nivel 20.
  7. **Hechicero (`Mana + Metamagia`)**: Usa `Metamagia` para moldear temporalmente sus conjuros al lanzarlos (aumentar dano, cambiar numero de objetivos, aplicar estados alterados al enemigo u otorgar beneficios propios), con resistencia e inmunidad elemental de linaje.
  8. **Brujo (`Mana + Favor`)**: Elige Patrono a Nivel 1; gana `Favor` mediante comunion, rituales y cumpliendo condiciones contractuales (perdiendo `Favor` si incumple), gastandolo en sostener invocaciones, potenciar *Descarga Sobrenatural* y mantener maldiciones.
  9. **Convocador (`Mana + Enlace`)**: Cada criatura convocada reserva `Enlace` proporcional a su poder (pudiendo mantenerse permanente); comandar habilidades definitivas consume `Enlace`, y liberar o cerrar definitivas libera el `Enlace` para nuevas convocaciones (`1..3` entidades).
  10. **Druida (`Mana + Esencia Salvaje`)**: Recarga `Esencia Salvaje` lanzando trucos/hechizos y descansando; la gasta en transformaciones de *Forma Salvaje* y facultades naturales, pudiendo gastar y recargar incluso estando ya transformado en niveles superiores.
- **Hibridas (`Vigor + Mana`)**:
  11. **Paladin**: Elige Juramento gris a Nivel 1; fusiona recursos en *Castigo Juramentado*, *Imposicion de Manos*, *Ataque Extra*, *Aura de Presencia* (`+CAR` a salvaciones) y *Campeon del Juramento*.
  12. **Explorador**: Usa Mana en *Marca del Cazador* y magia de ruta para potenciar disparos/ataques de Vigor (`+1d6..+1d10`, ignorar cobertura) y optimizar viajes/forrajeo, con especializacion de cazador y *Azote de la Frontera*.
  13. **Chaman**: Combina combate tribal y *Totems* fisicos de Vigor con augurios/magia elemental de Mana, *Armas Imbuidas* (`Fuego/Frio/Rayo/Viento`), *Trance 4h*, *Vinculo Ancestral* y hasta `4` Totems simultaneos en Nivel 20.
  14. **Bardo**: Entrelaza esgrima/evasion (*Floreos* de Vigor) con magia de palabra/psiquica, *Inspiracion* (`d6..d12`), *Polifacetico* (`+mitad` competencia universal), *Pericia*, *Secretos Magicos* y *Voz del Destino*.
