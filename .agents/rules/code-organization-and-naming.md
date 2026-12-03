---
trigger: always_on
---

# Organizacion Modular y Nomenclatura de Codigo

Reglas obligatorias de estructura de directorios, nombrado explicito de archivos y tamano maximo de modulos en `src/`.

## 1. Prohibicion Absoluta de Archivos `index.ts`
- Queda estrictamente prohibido crear o mantener archivos llamados `index.ts` en cualquier ruta dentro de `src/` (incluyendo `barrel files` de re-exportacion y puntos de entrada genericos).
- Todo archivo `.ts` debe poseer un nombre en `kebab-case` en ingles que describa con precision su responsabilidad o entidad de dominio (ej. `src/main.ts`, `seeded-rng.ts`, `world-clock.ts`, `command-bus.ts`, `ironman-storage.ts`, `spell-casting.ts`).
- Todas las importaciones deben apuntar directamente al modulo descriptivo correspondiente con extension `.js` (bajo `moduleResolution: NodeNext`).

## 2. Organizacion Vertical por Dominio, Arquetipo, Clase y Raza
- Prohibido agrupar multiples razas, multiples clases o dominios inconexos en archivos monoliticos horizontales.
- **Razas (`src/rules/ancestries/`)**: Organizadas en subcarpetas por categoria racial (`hume/`, `elf/`, `orcus/`, `feral/`) con un archivo individual por raza (`human.ts`, `dwarf.ts`, `high-elf.ts`, etc.) ensamblados en `ancestry-registry.ts`.
- **Clases (`src/rules/classes/`)**: Organizadas en subcarpetas por arquetipo (`martial/`, `mystic/`, `hybrid/`) y una carpeta dedicada por cada clase (`warrior/`, `rogue/`, `mage/`, `paladin/`, etc.) separando definicion (`*-definition.ts`), mecanicas de recursos (`*-mechanics.ts`) y tecnicas (`*-techniques.ts`).
- **Catalogos extensos (`spells/`, `inventory/`, `actor/`)**: Los catalogos y subsistemas grandes deben dividirse en subcarpetas y modulos cohesivos por rango, categoria de objeto o responsabilidad funcional.

## 3. Tope Estricto de Tamano por Archivo (`Max 500 Lineas`)
- Ningun archivo `.ts` dentro de `src/` puede superar las **500 lineas**.
- Al disenar nuevas funcionalidades o expandir catalogos/sistemas existentes, dividir preventivamente las responsabilidades en submodulos cohesivos antes de aproximarse al umbral de 450-500 lineas.
- Estas invariantes estan verificadas automaticamente en `tests/guardrails.test.ts`.
