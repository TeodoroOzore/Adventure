import { describe, expect, it } from 'vitest';
import { createRngState } from '../src/core/rng/seeded-rng.js';
import {
  getBiomeLabel,
  getClimateLabel,
  getLocationKindLabel,
  getSituationArchetypeLabel,
} from '../src/i18n/world-labels.js';
import {
  addGraphEdge,
  addGraphNode,
  createEmptyGraph,
} from '../src/procgen/graph/graph-builder.js';
import type { QuestNodeData } from '../src/procgen/graph/graph-types.js';
import {
  findDistinctSimplePaths,
  findShortestPath,
  validateProceduralGraph,
} from '../src/procgen/graph/graph-validator.js';
import { deriveWorldSeedProfile } from '../src/procgen/seeds/seed-profile.js';
import { SITUATION_ARCHETYPE_IDS } from '../src/procgen/seeds/situation-archetypes.js';
import {
  type StateMachineDefinition,
  createStateMachineInstance,
  getAvailableMachineEvents,
  stepStateMachine,
} from '../src/procgen/state-machine/finite-state-machine.js';
import {
  advanceProgressClock,
  createProgressClock,
  regressProgressClock,
} from '../src/procgen/state-machine/progress-clock.js';
import {
  EmptyWeightedTableError,
  type WeightedTable,
  rollWeightedTable,
} from '../src/procgen/tables/weighted-table.js';
import {
  BIOME_CATALOG,
  areBiomesCompatibleNeighbors,
  isClimateValidForBiome,
} from '../src/procgen/world/biome-registry.js';
import { BIOME_IDS, CLIMATE_IDS } from '../src/procgen/world/biome-types.js';
import {
  type GeographicNodeData,
  validateGeographicGraph,
} from '../src/procgen/world/geographic-graph-validator.js';
import {
  LOCATION_KIND_CATALOG,
  isLocationAllowedInBiome,
} from '../src/procgen/world/location-registry.js';
import { LOCATION_KIND_IDS } from '../src/procgen/world/location-types.js';

describe('Bloque 3.2 - Procedural Engine Base (Graphs, Tables, FSM, Clocks, Biomes, Seeds)', () => {
  describe('Combinatorial Graphs, Connectivity, and 3-to-8 Distinct Paths', () => {
    it('validates a quest graph with 100% connectivity, 4 distinct paths, and sub/secondary/derived objectives', () => {
      let graph = createEmptyGraph<QuestNodeData, { routeKind: string }>('quest-bruma', 'DIRECTED');
      const nodes: Array<{ id: string; data: QuestNodeData }> = [
        { id: 'entry', data: { role: 'ENTRY', optional: false, unlocksOrAltersNodeIds: [] } },
        {
          id: 'sub_sewers',
          data: { role: 'SUB_QUEST', optional: true, unlocksOrAltersNodeIds: ['boss'] },
        },
        {
          id: 'sub_informant',
          data: { role: 'SUB_QUEST', optional: true, unlocksOrAltersNodeIds: ['boss'] },
        },
        {
          id: 'sec_armory',
          data: { role: 'SECONDARY_OBJECTIVE', optional: true, unlocksOrAltersNodeIds: ['boss'] },
        },
        {
          id: 'der_ritual',
          data: { role: 'DERIVED_OBJECTIVE', optional: true, unlocksOrAltersNodeIds: ['boss'] },
        },
        {
          id: 'boss',
          data: { role: 'MAIN_OBJECTIVE', optional: false, unlocksOrAltersNodeIds: [] },
        },
      ];

      for (const n of nodes) {
        graph = addGraphNode(graph, { id: n.id, kind: n.data.role, tags: [], data: n.data });
      }

      const edges: Array<[string, string, number, string]> = [
        ['entry', 'sub_sewers', 2, 'stealth'],
        ['sub_sewers', 'boss', 2, 'infiltration'],
        ['entry', 'sub_informant', 1, 'dialogue'],
        ['sub_informant', 'boss', 3, 'blackmail'],
        ['entry', 'sec_armory', 2, 'sabotage'],
        ['sec_armory', 'boss', 2, 'assault'],
        ['sub_informant', 'der_ritual', 1, 'investigation'],
        ['der_ritual', 'boss', 1, 'arcane_counter'],
      ];

      for (let i = 0; i < edges.length; i += 1) {
        const edge = edges[i];
        if (edge !== undefined) {
          graph = addGraphEdge(graph, {
            id: `e-${i}`,
            from: edge[0],
            to: edge[1],
            weight: edge[2],
            kind: edge[3],
            data: { routeKind: edge[3] },
          });
        }
      }

      const validation = validateProceduralGraph(graph, {
        startNodeId: 'entry',
        targetNodeId: 'boss',
        requireFullConnectivity: true,
        requireAcyclic: true,
        minDistinctPaths: 3,
        maxDistinctPaths: 8,
      });

      expect(validation.valid).toBe(true);
      expect(validation.unreachableNodeIds).toEqual([]);
      expect(validation.distinctPathsFound).toBe(4);

      const shortest = findShortestPath(graph, 'entry', 'boss');
      expect(shortest.reachable).toBe(true);
      expect(shortest.totalWeight).toBe(3);
      expect(shortest.nodeIds).toEqual(['entry', 'sub_informant', 'der_ritual', 'boss']);
    });

    it('rejects disconnected nodes, cycles when DAG is required, and insufficient paths', () => {
      let graph = createEmptyGraph('broken-graph', 'DIRECTED');
      graph = addGraphNode(graph, { id: 'a', kind: 'ENTRY', tags: [], data: {} });
      graph = addGraphNode(graph, { id: 'b', kind: 'MAIN', tags: [], data: {} });
      graph = addGraphNode(graph, { id: 'isolated', kind: 'ORPHAN', tags: [], data: {} });
      graph = addGraphEdge(graph, {
        id: 'e1',
        from: 'a',
        to: 'b',
        weight: 1,
        kind: 'road',
        data: {},
      });
      graph = addGraphEdge(graph, {
        id: 'e2',
        from: 'b',
        to: 'a',
        weight: 1,
        kind: 'back',
        data: {},
      });

      const validation = validateProceduralGraph(graph, {
        startNodeId: 'a',
        targetNodeId: 'b',
        requireFullConnectivity: true,
        requireAcyclic: true,
        minDistinctPaths: 3,
        maxDistinctPaths: 8,
      });

      expect(validation.valid).toBe(false);
      expect(validation.unreachableNodeIds).toEqual(['isolated']);
      const codes = validation.issues.map((i) => i.code);
      expect(codes).toContain('DISCONNECTED_NODE');
      expect(codes).toContain('CYCLE_DETECTED');
      expect(codes).toContain('INSUFFICIENT_DISTINCT_PATHS');
      expect(findDistinctSimplePaths(graph, 'a', 'b', 8).length).toBe(1);
    });
  });

  describe('Hybrid Biome Model, Location Catalogs, and Geographic Coherence', () => {
    it('exposes complete biome, climate, location, and situation catalogs with neutral-Spanish i18n labels', () => {
      expect(BIOME_IDS.length).toBe(36);
      expect(LOCATION_KIND_IDS.length).toBe(81);
      expect(SITUATION_ARCHETYPE_IDS.length).toBe(26);

      for (const biomeId of BIOME_IDS) {
        expect(BIOME_CATALOG[biomeId].id).toBe(biomeId);
        expect(getBiomeLabel(biomeId).length).toBeGreaterThan(0);
      }
      for (const climateId of CLIMATE_IDS) {
        expect(getClimateLabel(climateId).length).toBeGreaterThan(0);
      }
      for (const kindId of LOCATION_KIND_IDS) {
        expect(LOCATION_KIND_CATALOG[kindId].id).toBe(kindId);
        expect(getLocationKindLabel(kindId).length).toBeGreaterThan(0);
      }
      for (const archId of SITUATION_ARCHETYPE_IDS) {
        expect(getSituationArchetypeLabel(archId).length).toBeGreaterThan(0);
      }
    });

    it('enforces coherent host biomes, climates, and neighboring biome transitions', () => {
      expect(isLocationAllowedInBiome('TREE_CITY', 'DEEP_FOREST')).toBe(true);
      expect(isLocationAllowedInBiome('TREE_CITY', 'JUNGLE')).toBe(true);
      expect(isLocationAllowedInBiome('TREE_CITY', 'DESERT')).toBe(false);
      expect(isLocationAllowedInBiome('SHIP_GRAVEYARD', 'COAST')).toBe(true);
      expect(isLocationAllowedInBiome('SHIP_GRAVEYARD', 'MOUNTAIN')).toBe(false);
      expect(isLocationAllowedInBiome('OASIS_CITY', 'DESERT')).toBe(true);
      expect(isLocationAllowedInBiome('OASIS_CITY', 'ETERNAL_WINTER')).toBe(false);

      expect(areBiomesCompatibleNeighbors('FOREST', 'DEEP_FOREST')).toBe(true);
      expect(areBiomesCompatibleNeighbors('ETERNAL_WINTER', 'JUNGLE')).toBe(false);
      expect(isClimateValidForBiome('DESERT', 'SCORCHING')).toBe(true);
      expect(isClimateValidForBiome('DESERT', 'BLIZZARD')).toBe(false);

      let geo = createEmptyGraph<GeographicNodeData, { hours: number }>(
        'region-west',
        'UNDIRECTED',
      );
      geo = addGraphNode(geo, {
        id: 'n1',
        kind: 'TOWN',
        tags: ['start'],
        data: {
          biomeId: 'FOREST',
          locationKindId: 'TOWN',
          climateId: 'TEMPERATE',
          dangerLevel: 2,
          activeEventIds: [],
        },
      });
      geo = addGraphNode(geo, {
        id: 'n2',
        kind: 'TREE_CITY',
        tags: ['canopy'],
        data: {
          biomeId: 'DEEP_FOREST',
          locationKindId: 'TREE_CITY',
          climateId: 'FOGGY',
          dangerLevel: 4,
          activeEventIds: [],
        },
      });
      geo = addGraphEdge(geo, {
        id: 'road-1',
        from: 'n1',
        to: 'n2',
        weight: 4,
        kind: 'trail',
        data: { hours: 4 },
      });

      const validResult = validateGeographicGraph(geo, { startNodeId: 'n1' });
      expect(validResult.valid).toBe(true);
      expect(validResult.coherenceIssues).toEqual([]);

      // Now add an incoherent node (TREE_CITY in DESERT connected directly to DEEP_FOREST)
      let badGeo = addGraphNode(geo, {
        id: 'n3',
        kind: 'TREE_CITY',
        tags: [],
        data: {
          biomeId: 'DESERT',
          locationKindId: 'TREE_CITY',
          climateId: 'BLIZZARD',
          dangerLevel: 5,
          activeEventIds: [],
        },
      });
      badGeo = addGraphEdge(badGeo, {
        id: 'bad-edge',
        from: 'n2',
        to: 'n3',
        weight: 3,
        kind: 'road',
        data: { hours: 3 },
      });

      const invalidResult = validateGeographicGraph(badGeo, { startNodeId: 'n1' });
      expect(invalidResult.valid).toBe(false);
      const issueCodes = invalidResult.coherenceIssues.map((c) => c.code);
      expect(issueCodes).toContain('INCOMPATIBLE_HOST_BIOME');
      expect(issueCodes).toContain('INCOMPATIBLE_CLIMATE_FOR_BIOME');
      expect(issueCodes).toContain('INCOHERENT_BIOME_TRANSITION');
    });
  });

  describe('Conditional Weighted Tables', () => {
    it('evaluates predicates, tags, and multipliers deterministically', () => {
      const table: WeightedTable<
        string,
        {
          biome: string;
          tags?: readonly string[];
          weightMultipliersByTag?: Readonly<Record<string, number>>;
        }
      > = {
        id: 'travel-encounters',
        entries: [
          {
            id: 'swamp-fever',
            value: 'SWAMP_MIASMA',
            baseWeight: 10,
            tags: ['disease'],
            requiredTags: ['biome:swamp'],
          },
          {
            id: 'bandit-toll',
            value: 'BANDIT_AMBUSH',
            baseWeight: 10,
            tags: ['combat'],
            predicate: (ctx) => ctx.biome !== 'HIGH_SEAS',
          },
        ],
      };

      const rng1 = createRngState('seed-table-01', 'encounter/test');
      const rng2 = createRngState('seed-table-01', 'encounter/test');
      const ctx = {
        biome: 'SWAMP',
        tags: ['biome:swamp'],
        weightMultipliersByTag: { disease: 2.5 },
      };

      const r1 = rollWeightedTable(table, ctx, rng1);
      const r2 = rollWeightedTable(table, ctx, rng2);

      expect(r1.value).toEqual(r2.value);
      expect(r1.nextState).toEqual(r2.nextState);

      expect(() =>
        rollWeightedTable(table, { biome: 'HIGH_SEAS', tags: ['biome:sea'] }, rng1),
      ).toThrowError(EmptyWeightedTableError);
    });
  });

  describe('Finite State Machine and ProgressClock', () => {
    it('transitions FSM immutably with guards and locks on terminal state', () => {
      interface PuzzleCtx {
        readonly hasKey: boolean;
        readonly alarmRaised: boolean;
      }
      const puzzleDef: StateMachineDefinition<
        'LOCKED' | 'UNLOCKED' | 'COLLAPSED',
        'INSPECT' | 'OPEN' | 'FORCE',
        PuzzleCtx
      > = {
        id: 'vault-door',
        initialState: 'LOCKED',
        terminalStates: ['UNLOCKED', 'COLLAPSED'],
        transitions: [
          {
            from: 'LOCKED',
            event: 'OPEN',
            to: 'UNLOCKED',
            guard: (ctx) => ctx.hasKey,
          },
          {
            from: 'LOCKED',
            event: 'FORCE',
            to: 'COLLAPSED',
            effect: (ctx) => ({ ...ctx, alarmRaised: true }),
          },
        ],
      };

      const instance = createStateMachineInstance(puzzleDef, { hasKey: false, alarmRaised: false });
      expect(getAvailableMachineEvents(puzzleDef, instance)).toEqual(['FORCE']);

      const blocked = stepStateMachine(puzzleDef, instance, 'OPEN');
      expect(blocked.transitioned).toBe(false);
      expect(blocked.nextState).toBe('LOCKED');

      const forced = stepStateMachine(puzzleDef, instance, 'FORCE');
      expect(forced.transitioned).toBe(true);
      expect(forced.isTerminal).toBe(true);
      expect(forced.instance.context.alarmRaised).toBe(true);
      expect(forced.instance.history).toEqual(['LOCKED', 'COLLAPSED']);
      expect(getAvailableMachineEvents(puzzleDef, forced.instance)).toEqual([]);
    });

    it('advances and regresses ProgressClock with threshold firing and completion', () => {
      const clock = createProgressClock({
        id: 'siege-clock',
        labelKey: 'clock.siege_progress',
        maxSegments: 6,
        thresholds: [
          { atSegment: 2, thresholdId: 'SUPPLY_LINES_CUT' },
          { atSegment: 4, thresholdId: 'OUTER_WALL_BREACHED' },
        ],
      });

      const step1 = advanceProgressClock(clock, 3);
      expect(step1.nextSegments).toBe(3);
      expect(step1.newlyTriggeredThresholds).toEqual(['SUPPLY_LINES_CUT']);
      expect(step1.justCompleted).toBe(false);

      const step2 = regressProgressClock(step1.nextClock, 1);
      expect(step2.nextSegments).toBe(2);

      const step3 = advanceProgressClock(step2.nextClock, 4);
      expect(step3.nextSegments).toBe(6);
      expect(step3.newlyTriggeredThresholds).toEqual(['OUTER_WALL_BREACHED']);
      expect(step3.justCompleted).toBe(true);
      expect(step3.nextClock.completed).toBe(true);
    });
  });

  describe('Multi-Focus Seed + Sub-Seed World Profile', () => {
    it('derives deterministic multi-focus world profiles with coherent starting location and diverse concurrent regions', () => {
      const p1 = deriveWorldSeedProfile('semilla-reino-ceniza');
      const p2 = deriveWorldSeedProfile('semilla-reino-ceniza');

      expect(p1).toEqual(p2);
      expect(p1.concurrentWorldSituations.length).toBe(5);
      expect(new Set(p1.concurrentWorldSituations).size).toBe(5);
      expect(isLocationAllowedInBiome(p1.startingLocationKind, p1.startingBiome)).toBe(true);

      const forced = deriveWorldSeedProfile('semilla-reino-ceniza', {
        forcedStartingSituation: 'POLITICAL_INTRIGUE',
        regionCount: 6,
      });
      expect(forced.startingSituation).toBe('POLITICAL_INTRIGUE');
      expect(forced.regionalSeeds.length).toBe(6);
      expect(new Set(forced.concurrentWorldSituations).size).toBe(6);
      expect(isLocationAllowedInBiome(forced.startingLocationKind, forced.startingBiome)).toBe(
        true,
      );
    });
  });
});
