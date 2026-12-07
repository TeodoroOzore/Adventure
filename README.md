# text-adventure

Juego de rol y aventuras basado puramente en texto, 100% local y offline, con generacion procedural determinista mediante *seeds*, ambientado en un universo original de fantasia medieval oscura y moralidad gris.

## Reglas Permanentes y Gobernanza del Proyecto

Toda sesion de desarrollo (humana o asistida por agentes) se rige de forma obligatoria por:
- [AGENTS.md](./AGENTS.md): Invariantes maestras de arquitectura, determinismo, idioma y diseno.
- [.agents/rules/worldbuilding-and-language.md](./.agents/rules/worldbuilding-and-language.md): Espanol neutro estricto, i18n y separacion absoluta del mundo real.
- [.agents/rules/architecture-and-determinism.md](./.agents/rules/architecture-and-determinism.md): Motor offline sin IA, PRNG jerarquico por *seed* y fronteras hexagonales.
- [.agents/rules/game-design-pillars.md](./.agents/rules/game-design-pillars.md): Pilares RPG, tiradas d20 visibles, salvaciones ante fallos criticos y modo Ironman con Cementerio.
- [.agents/rules/incremental-gamedev-workflow.md](./.agents/rules/incremental-gamedev-workflow.md): Metodologia de construccion incremental por capas y cortes verticales.
- [.agents/rules/code-organization-and-naming.md](./.agents/rules/code-organization-and-naming.md): Prohibicion de archivos `index.ts`, organizacion vertical por categoria/raza y arquetipo/clase, y subdivision modular por responsabilidad sin monolitos.

## Documentacion Base

1. [01 - Vision, Fantasia Central y Pilares](./docs/01-vision-and-pillars.md)
2. [02 - Arquitectura Tecnica del Motor](./docs/02-architecture.md)
3. [03 - Generacion Procedural y Worldbuilding](./docs/03-procedural-and-worldbuilding.md)
4. [04 - Hoja de Ruta y Flujo de Trabajo](./docs/04-roadmap-and-workflow.md)

## Estructura del Workspace

```text
text-adventure/
├── AGENTS.md                  # Reglas maestras de cumplimiento obligatorio
├── .agents/rules/             # Reglas modulares siempre activas
├── docs/                      # Documentos base de diseno y arquitectura
├── src/
│   ├── core/                  # PRNG determinista, reloj global, bus comando/evento
│   ├── rules/                 # Sistema d20, atributos, razas, clases, estados, salvaciones
│   ├── procgen/               # Grafos combinatorios, maquinas de estado y tablas
│   ├── systems/               # Gremio, preparacion, viaje, combate, dialogo, facciones
│   ├── persistence/           # Guardado transaccional Ironman y Cementerio de Caidos
│   ├── i18n/es/               # Diccionarios y plantillas en espanol neutro
│   ├── cli/                   # Adaptador de terminal con menus contextuales numerados
│   └── main.ts                # Punto de entrada
└── tests/
    └── guardrails.test.ts     # Verificacion automatica de arquitectura, determinismo e idioma
```

## Requisitos y Comandos

Requiere **Node.js >= 24.0.0** y **npm**.

```bash
# Instalar dependencias
npm install

# Ejecutar verificacion completa (tipado + linter + tests guardianes)
npm run verify

# Comandos individuales
npm run typecheck
npm run lint
npm run format
npm test
npm start
```
