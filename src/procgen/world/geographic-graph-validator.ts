import type { GraphValidationIssue, ProceduralGraph } from '../graph/graph-types.js';
import { type ValidateGraphOptions, validateProceduralGraph } from '../graph/graph-validator.js';
import { areBiomesCompatibleNeighbors, isClimateValidForBiome } from './biome-registry.js';
import type { BiomeId, ClimateId } from './biome-types.js';
import { isLocationAllowedInBiome } from './location-registry.js';
import type { LocationKindId } from './location-types.js';

export interface GeographicNodeData {
  readonly biomeId: BiomeId;
  readonly locationKindId: LocationKindId;
  readonly climateId: ClimateId;
  readonly dangerLevel: number;
  readonly planeId?: string;
  readonly activeEventIds: readonly string[];
}

export interface GeographicCoherenceIssue {
  readonly code:
    | 'INCOMPATIBLE_HOST_BIOME'
    | 'INCOMPATIBLE_CLIMATE_FOR_BIOME'
    | 'INCOHERENT_BIOME_TRANSITION';
  readonly message: string;
  readonly nodeId?: string;
  readonly edgeId?: string;
}

export interface GeographicGraphValidationResult {
  readonly valid: boolean;
  readonly structuralIssues: readonly GraphValidationIssue[];
  readonly coherenceIssues: readonly GeographicCoherenceIssue[];
  readonly distinctPathsFound?: number;
}

export function validateGeographicGraph<TEdgeData>(
  graph: ProceduralGraph<GeographicNodeData, TEdgeData>,
  options?: ValidateGraphOptions,
): GeographicGraphValidationResult {
  const structural = validateProceduralGraph(graph, options);
  const coherenceIssues: GeographicCoherenceIssue[] = [];
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));

  for (const node of graph.nodes) {
    const { biomeId, locationKindId, climateId } = node.data;
    if (!isLocationAllowedInBiome(locationKindId, biomeId)) {
      coherenceIssues.push({
        code: 'INCOMPATIBLE_HOST_BIOME',
        message: `Location kind "${locationKindId}" is not coherent with host biome "${biomeId}" on node "${node.id}".`,
        nodeId: node.id,
      });
    }
    if (!isClimateValidForBiome(biomeId, climateId)) {
      coherenceIssues.push({
        code: 'INCOMPATIBLE_CLIMATE_FOR_BIOME',
        message: `Climate "${climateId}" is invalid for biome "${biomeId}" on node "${node.id}".`,
        nodeId: node.id,
      });
    }
  }

  for (const edge of graph.edges) {
    const fromNode = nodesById.get(edge.from);
    const toNode = nodesById.get(edge.to);
    if (fromNode === undefined || toNode === undefined) {
      continue;
    }
    const fromPlane = fromNode.data.planeId ?? 'MATERIAL';
    const toPlane = toNode.data.planeId ?? 'MATERIAL';
    if (
      fromPlane === toPlane &&
      !areBiomesCompatibleNeighbors(fromNode.data.biomeId, toNode.data.biomeId)
    ) {
      coherenceIssues.push({
        code: 'INCOHERENT_BIOME_TRANSITION',
        message: `Direct edge "${edge.id}" transitions incoherently between "${fromNode.data.biomeId}" and "${toNode.data.biomeId}".`,
        edgeId: edge.id,
      });
    }
  }

  return {
    valid: structural.valid && coherenceIssues.length === 0,
    structuralIssues: structural.issues,
    coherenceIssues,
    ...(structural.distinctPathsFound !== undefined
      ? { distinctPathsFound: structural.distinctPathsFound }
      : {}),
  };
}
