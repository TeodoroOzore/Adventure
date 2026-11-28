# Especificacion de Arsenal, Evolucion de Equipo y Compendio de Conjuros

Este documento formaliza la arquitectura hibrida determinista de **objetos equipables, herramientas, consumibles, evolucion de rareza en 5 grados, Sintonizacion y compendio curado de conjuros** previa a la capa de generacion procedural de mundo (Fase 3).

---

## 1. Catalogo Base de Chasis (`87` Plantillas Curadas)

El motor separa los **chasis mecanicos curados** (`BASE_ITEM_TEMPLATES` en `src/rules/inventory/index.ts`) de su **evolucion procedural determinista por seed** (`src/rules/equipment-evolution/index.ts`).

### 1.1 Armas (`27` Chasis) y Canalizadores Misticos (`4` Chasis)
- **Simples cuerpo a cuerpo y arrojadizas (`6` + `1` baston)**: `DAGGER` (`1d4` perforante, `NICK`), `SICKLE` (`1d4` cortante, `NICK`), `HANDAXE` (`1d6` cortante, `VEX`), `JAVELIN` (`1d6` perforante arrojadiza, `SLOW`), `MACE` (`1d6` contundente, `SAP`), `SPEAR` (`1d6/1d8` perforante, `SAP`) y `QUARTERSTAFF` (`1d6/1d8` contundente, `TOPPLE`).
- **Simples a distancia (`2`)**: `SHORTBOW` (`1d6`, `VEX`) y `LIGHT_CROSSBOW` (`1d8`, `LOADING`, `SLOW`).
- **Marciales cuerpo a cuerpo (`13`)**: `SHORTSWORD` (`VEX`), `SCIMITAR` (`NICK`), `RAPIER` (`VEX`), `LONGSWORD` (`SAP`), `BATTLEAXE` (`TOPPLE`), `WARHAMMER` (`PUSH`), `FLAIL` (`SAP`), `MORNINGSTAR` (`SAP`), `TRIDENT` (`TOPPLE`), `GREATAXE` (`CLEAVE`), `GREATSWORD` (`GRAZE`), `HALBERD` (`CLEAVE`) y `MAUL` (`TOPPLE`).
- **Marciales a distancia y polvora (`5`)**: `HAND_CROSSBOW` (`VEX`), `LONGBOW` (`SLOW`), `HEAVY_CROSSBOW` (`PUSH`), `PISTOL` (`1d10`, `LOADING`, `FIREARM`, `VEX`) y `MUSKET` (`1d12`, `TWO_HANDED`, `LOADING`, `FIREARM`, `SLOW`).
- **Canalizadores misticos (`4`, categoria `FOCUS`)**: `ARCANE_ORB` (Orbe Arcano), `GRIMOIRE_FOCUS` (Grimorio Canalizador), `RELIQUARY_SYMBOL` (Simbolo Relicario) y `TOTEMIC_FETISH` (Fetiche Totemico). Competentes para las `10` clases usuarias de Mana (`6` Misticas + `4` Hibridas).

### 1.2 Armaduras, Escudos, Indumentaria, Herramientas y Consumibles (`56` Chasis)
- **Armaduras (`16`)**:
  - `CLOTHING` (`4`): `CLOTH_ROBES`, `RITUAL_VESTMENTS`, `DISCIPLINE_GARB` y `WARDED_ROBES` (`+1` sobre formula sin armadura).
  - `LIGHT` (`3`): `PADDED_ARMOR`, `LEATHER_ARMOR` y `STUDDED_LEATHER`.
  - `MEDIUM` (`5`): `HIDE_ARMOR`, `CHAIN_SHIRT`, `SCALE_MAIL`, `BREASTPLATE` y `HALF_PLATE`.
  - `HEAVY` (`4`): `RING_MAIL`, `CHAINMAIL`, `SPLINT_ARMOR` y `FULL_PLATE`.
- **Escudos (`3`)**: `BUCKLER_SHIELD` (`+1 CA`), `WOODEN_SHIELD` (`+2 CA`) y `TOWER_SHIELD` (`+3 CA`).
- **Equipo de ranura (`21`)**: Yelmos (`4`), Capas (`3`), Guantes (`3`), Botas (`3`), Collares (`2`), Amuletos (`2`), Anillos (`2`) y Cinturon/Bolsa de Componentes (`2`).
- **Herramientas (`6`)**: `THIEVES_TOOLS`, `HEALER_HERBAL_KIT`, `ALCHEMIST_POISON_KIT`, `CLIMBING_RIG`, `LANTERN` y `TORCH`.
- **Consumibles (`10`)**: `RATIONS`, `WATERSKIN`, `HEALING_TONIC`, `MANA_ETHER`, `SMELLING_SALTS`, `BANDAGES`, `ANTITOXIN_VIAL`, `DISEASE_SALVE`, `ELEMENTAL_BLADE_OIL` y `AMMUNITION_PACK`.

---

## 2. Evolucion Universal en 5 Grados y Sintonizacion (`Max 3`)

Cualquier chasis equipable puede evolucionar de forma determinista mediante `generateEvolvedEquipment`:

1. **`BASE` (Base)**: Materiales comunes (`IRON`, `COMMON_STEEL`, `ASH_WOOD`, `CURED_LEATHER`, `LINEN_CLOTH`, `BRONZE`, `CRYSTAL_GLASS`). Estadisticas base del chasis, sin Sintonizacion.
2. **`ADVANCED` (Avanzado)**: Materiales raros no magicos (`DEEPFORGE_STEEL`, `ALCHEMICAL_SILVER`, `COLD_IRON`, `PRIMAL_BONE`, `HARDENED_SCALE`, `UMBRAL_SILK`, `LUNAR_STEEL`). Otorga mejoras artesanales no magicas (`+1` ataque/dano, `+1 CD` en canalizadores, `+1 CA` o `+2 Vigor`, y `-1` Carga con `LUNAR_STEEL` o `UMBRAL_SILK`). No requiere Sintonizacion.
3. **`MAGIC` (Magico)**: Encantado con uno de los `10` tipos de dano elementales/misticos (`+1d4` elemental en armas, resistencia elemental en defensas o `+3 Mana` en anillos/canalizadores). No requiere Sintonizacion.
4. **`EPIC` (Epico)**: Pieza magica avanzada con nombre propio evocador (`customProperNameKey`), bonificadores multiples (`+2`, `+1d6` elemental, estados al impactar, resistencias y reservas de Vigor/Mana). **Exige Sintonizacion (`1h`, maximo `3` simultaneos)**.
5. **`LEGENDARY` (Legendario)**:
   - **Existencia unica por semilla de mundo**: Identificado por `uniqueWorldKey`; el motor impide generar duplicados dentro del mismo mundo (`existingWorldUniqueKeys`).
   - **Trasfondo narrativo propio**: Incluye `loreHistoryKey` con su historia dentro del mundo oscuro de moralidad gris.
   - **Poder maximo y Sintonizacion**: Bonificadores cumbre (`+3`, `+1d8` elemental, resistencia y reservas expandidas), restringido a recompensas de misiones supremas y sujeto al limite de **Sintonizacion (`1h`, maximo `3` objetos sintonizados por personaje)**.
   - Si un personaje equipa un objeto `EPIC` o `LEGENDARY` sin sintonizarlo primero, sus propiedades magicas permanecen latentes e inactivas.

---

## 3. Compendio Curado de Conjuros (`108` Base + `18` Variantes)

Definido en `src/rules/spells/index.ts` para las **10 clases usuarias de Mana**:
- **6 Misticas (`MAGE`, `PRIEST`, `SORCERER`, `WARLOCK`, `SUMMONER`, `DRUID`)**: Rangos `0` a `V`.
- **4 Hibridas (`PALADIN`, `RANGER`, `SHAMAN`, `BARD`)**: Rangos `0` a `III` (mas **Secretos Magicos** del Bardo en Nivel 10+, que permite aprender hasta `2` conjuros de cualquier lista dentro de su rango maximo `<= III`).

### 3.1 Distribucion por Rango
- **Rango `0` (Trucos — `0 Mana`, `6s`)**: `18` conjuros con escalado automatico de dados en niveles `5`, `11` y `17`.
- **Rango `I` (`3 Mana` base)**: `22` conjuros ofensivos, curativos, sociales, de invocacion menor y rituales.
- **Rango `II` (`6 Mana` base)**: `20` conjuros tacticos, movilidad, infiltracion, purificacion y control.
- **Rango `III` (`10 Mana` base)**: `20` conjuros maestros y cumbre de clases Hibridas.
- **Rango `IV` (`15 Mana` base)**: `14` conjuros de alta magia mistica y grandes invocaciones (`3 Enlace`).
- **Rango `V` (`22 Mana` base — Recompensa Exclusiva)**: `14` arcanos supremos.

### 3.2 Regla Inquebrantable de Rango `V` y Variantes
- **Bloqueo de Rango `V` por progresion**: Todos los conjuros de Rango `V` tienen `acquisitionMode: 'QUEST_OR_FACTION_REWARD'`. Subir a Nivel 17+ otorga la capacidad mistica (`maxSpellRank = 5`), pero **ningun conjuro de Rango `V` puede aprenderse ni lanzarse sin haberlo desbloqueado antes como recompensa de mision compleja, santuario antiguo o faccion** (`UNLOCK_ACTOR_REWARD_SPELL`).
- **Variantes de Conjuro (`18`)**: Permutan tipo de dano, estado alterado aplicado, dados adicionales o costo de Mana sobre un conjuro base (algunas abiertas a especializacion y otras bloqueadas tras misiones).
