---
trigger: always_on
---

# Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)

Estas reglas se aplican de forma estricta a todo texto narrativo, diccionario de idioma, plantilla procedural, test y documento del proyecto.

## 1. Espanol Neutro Estricto
- Todo el contenido del juego base (`src/i18n/es/`) y la documentacion (`docs/`) debe estar escrito en **espanol neutro**.
- Usar segunda persona singular `tu` y segunda persona plural `ustedes`.
- Quedan estrictamente prohibidos:
  - Modismos peninsulares (`vosotros`, `os`, `vuestro`, `coger`, `vale`, `tio`, `chaval`, `ostia`).
  - Modismos regionales latinoamericanos (voseo `vos tenes/podes`, `che`, `boludo`, `weon`, `wey`, `platicar`, `ahorita`).
  - Emojis o emoticonos graficos en cualquier texto, interfaz, log o comentario.

## 2. Separacion Estricta del Mundo Real
- El universo es de **fantasia medieval oscura original**.
- Queda prohibido usar nombres geograficos, gentilicios, monedas historicas especificas, religiones reales o referencias culturales a la Espana medieval o cualquier nacion real (ej. prohibido *Castilla*, *Toledo*, *Aragon*, *Navarra*, *Granada*, *Europa*, *Reconquista*, *Inquisicion espanola*, *maravedi*, etc.).
- **Toponimos y lugares**: Construir nombres evocadores de fantasia en espanol neutro mediante estructuras descriptivas o simbolicas (ej. *Castillo de la Bruma*, *Puerto Blanco*, *Fuerte Quebrado*, *Pantano de la Ceniza*, *Vigilia del Norte*) o toponimos ficticios originales.
- **Nombres propios de personajes**: Los nombres propios de NPCs, deidades ficticias o linajes no tienen atadura idiomatica; es valido y deseable usar nombres variados como *Derek*, *Elizabeth*, *Aldric*, *Rowan*, *Helena*, *Kaelen*, *Miriam*, *Garrick*, etc.

## 3. Arquitectura Multilenguaje (i18n)
- Ningun modulo en `src/core/`, `src/rules/`, `src/procgen/`, `src/systems/` o `src/cli/` debe contener cadenas narrativas fijas incrustadas en espanol.
- El motor emite claves semanticas y parametros estructurados; la capa `src/i18n/` resuelve las plantillas, textos de menu y concordancia gramatical (genero y numero).
- Todo identificador de codigo (archivos, tipos, propiedades, funciones, constantes) debe escribirse en **ingles**.
