import { buildAdjacencyList } from './graph-builder.js';
import type {
  GraphValidationIssue,
  GraphValidationResult,
  ProceduralGraph,
  ShortestPathResult,
} from './graph-types.js';

export interface ValidateGraphOptions {
  readonly startNodeId?: string;
  readonly targetNodeId?: string;
  readonly requireFullConnectivity?: boolean;
  readonly minDistinctPaths?: number;
  readonly maxDistinctPaths?: number;
  readonly requireAcyclic?: boolean;
  readonly pathSearchLimit?: number;
}

export function findReachableNodeIds<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  startNodeId: string,
): ReadonlySet<string> {
  const adjacency = buildAdjacencyList(graph);
  const visited = new Set<string>();
  if (!adjacency.has(startNodeId)) {
    return visited;
  }

  const queue: string[] = [startNodeId];
  visited.add(startNodeId);

  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    if (current === undefined) {
      continue;
    }
    const neighbors = adjacency.get(current) ?? [];
    for (const entry of neighbors) {
      if (!visited.has(entry.to)) {
        visited.add(entry.to);
        queue.push(entry.to);
      }
    }
  }

  return visited;
}

/**
 * Computes the minimum-weight path between two nodes using Dijkstra's algorithm.
 */
export function findShortestPath<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  startNodeId: string,
  targetNodeId: string,
): ShortestPathResult {
  const adjacency = buildAdjacencyList(graph);
  if (!adjacency.has(startNodeId) || !adjacency.has(targetNodeId)) {
    return { reachable: false, nodeIds: [], totalWeight: Number.POSITIVE_INFINITY };
  }

  const distances = new Map<string, number>();
  const previous = new Map<string, string>();
  const unvisited = new Set<string>();

  for (const node of graph.nodes) {
    distances.set(node.id, Number.POSITIVE_INFINITY);
    unvisited.add(node.id);
  }
  distances.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let closestNode: string | undefined;
    let closestDist = Number.POSITIVE_INFINITY;
    for (const candidate of unvisited) {
      const dist = distances.get(candidate) ?? Number.POSITIVE_INFINITY;
      if (dist < closestDist) {
        closestDist = dist;
        closestNode = candidate;
      }
    }

    if (closestNode === undefined || closestDist === Number.POSITIVE_INFINITY) {
      break;
    }

    unvisited.delete(closestNode);
    if (closestNode === targetNodeId) {
      break;
    }

    const neighbors = adjacency.get(closestNode) ?? [];
    for (const { to, edge } of neighbors) {
      if (!unvisited.has(to)) {
        continue;
      }
      const nextDist = closestDist + Math.max(0, edge.weight);
      const currentBest = distances.get(to) ?? Number.POSITIVE_INFINITY;
      if (nextDist < currentBest) {
        distances.set(to, nextDist);
        previous.set(to, closestNode);
      }
    }
  }

  const finalDistance = distances.get(targetNodeId) ?? Number.POSITIVE_INFINITY;
  if (finalDistance === Number.POSITIVE_INFINITY) {
    return { reachable: false, nodeIds: [], totalWeight: Number.POSITIVE_INFINITY };
  }

  const path: string[] = [];
  let cursor: string | undefined = targetNodeId;
  while (cursor !== undefined) {
    path.push(cursor);
    cursor = previous.get(cursor);
  }
  path.reverse();

  return {
    reachable: true,
    nodeIds: path,
    totalWeight: finalDistance,
  };
}

/**
 * Enumerates distinct simple paths between startNodeId and targetNodeId up to maxCount.
 * Used to verify the multi-path resolution pillar (e.g. 3 to 8 distinct routes).
 */
export function findDistinctSimplePaths<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  startNodeId: string,
  targetNodeId: string,
  maxCount = 16,
): readonly (readonly string[])[] {
  const adjacency = buildAdjacencyList(graph);
  if (!adjacency.has(startNodeId) || !adjacency.has(targetNodeId)) {
    return [];
  }

  const results: string[][] = [];
  const visited = new Set<string>([startNodeId]);
  const currentPath: string[] = [startNodeId];

  function dfs(current: string): void {
    if (results.length >= maxCount) {
      return;
    }
    if (current === targetNodeId) {
      results.push([...currentPath]);
      return;
    }

    const neighbors = adjacency.get(current) ?? [];
    for (const { to } of neighbors) {
      if (visited.has(to)) {
        continue;
      }
      visited.add(to);
      currentPath.push(to);
      dfs(to);
      currentPath.pop();
      visited.delete(to);
      if (results.length >= maxCount) {
        return;
      }
    }
  }

  dfs(startNodeId);
  return results;
}

export function hasDirectedCycle<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
): boolean {
  const adjacency = buildAdjacencyList(graph);
  const state = new Map<string, 0 | 1 | 2>();
  for (const node of graph.nodes) {
    state.set(node.id, 0);
  }

  function visit(nodeId: string): boolean {
    state.set(nodeId, 1);
    const neighbors = adjacency.get(nodeId) ?? [];
    for (const { to } of neighbors) {
      const nextState = state.get(to) ?? 0;
      if (nextState === 1) {
        return true;
      }
      if (nextState === 0 && visit(to)) {
        return true;
      }
    }
    state.set(nodeId, 2);
    return false;
  }

  for (const node of graph.nodes) {
    if ((state.get(node.id) ?? 0) === 0 && visit(node.id)) {
      return true;
    }
  }
  return false;
}

export function validateProceduralGraph<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  options?: ValidateGraphOptions,
): GraphValidationResult {
  const issues: GraphValidationIssue[] = [];
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();

  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      issues.push({
        code: 'DUPLICATE_NODE_ID',
        message: `Duplicate node id "${node.id}" in graph "${graph.id}".`,
        nodeId: node.id,
      });
    }
    nodeIds.add(node.id);
  }

  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) {
      issues.push({
        code: 'DUPLICATE_EDGE_ID',
        message: `Duplicate edge id "${edge.id}" in graph "${graph.id}".`,
        edgeId: edge.id,
      });
    }
    edgeIds.add(edge.id);

    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
      issues.push({
        code: 'DANGLING_EDGE_ENDPOINT',
        message: `Edge "${edge.id}" references missing endpoint ("${edge.from}" -> "${edge.to}").`,
        edgeId: edge.id,
      });
    }

    if (!Number.isFinite(edge.weight) || edge.weight < 0) {
      issues.push({
        code: 'NEGATIVE_EDGE_WEIGHT',
        message: `Edge "${edge.id}" has invalid negative or non-finite weight (${edge.weight}).`,
        edgeId: edge.id,
      });
    }
  }

  const startNodeId = options?.startNodeId ?? graph.nodes[0]?.id;
  const unreachableNodeIds: string[] = [];

  if (options?.requireFullConnectivity !== false && graph.nodes.length > 0) {
    if (startNodeId === undefined || !nodeIds.has(startNodeId)) {
      issues.push({
        code: 'MISSING_START_NODE',
        message: `Start node "${startNodeId ?? ''}" does not exist in graph "${graph.id}".`,
      });
    } else {
      const reachable = findReachableNodeIds(graph, startNodeId);
      for (const node of graph.nodes) {
        if (!reachable.has(node.id)) {
          unreachableNodeIds.push(node.id);
          issues.push({
            code: 'DISCONNECTED_NODE',
            message: `Node "${node.id}" is unreachable from "${startNodeId}" in graph "${graph.id}".`,
            nodeId: node.id,
          });
        }
      }
    }
  }

  if (options?.requireAcyclic === true && hasDirectedCycle(graph)) {
    issues.push({
      code: 'CYCLE_DETECTED',
      message: `Graph "${graph.id}" contains a cycle but requires an acyclic DAG structure.`,
    });
  }

  let distinctPathsFound: number | undefined;
  if (
    startNodeId !== undefined &&
    options?.targetNodeId !== undefined &&
    (options.minDistinctPaths !== undefined || options.maxDistinctPaths !== undefined)
  ) {
    if (!nodeIds.has(options.targetNodeId)) {
      issues.push({
        code: 'MISSING_TARGET_NODE',
        message: `Target node "${options.targetNodeId}" does not exist in graph "${graph.id}".`,
      });
    } else {
      const searchCap = Math.max(
        options.pathSearchLimit ?? 32,
        (options.maxDistinctPaths ?? 8) + 1,
      );
      const paths = findDistinctSimplePaths(graph, startNodeId, options.targetNodeId, searchCap);
      distinctPathsFound = paths.length;

      if (options.minDistinctPaths !== undefined && paths.length < options.minDistinctPaths) {
        issues.push({
          code: 'INSUFFICIENT_DISTINCT_PATHS',
          message: `Found ${paths.length} distinct paths from "${startNodeId}" to "${options.targetNodeId}"; minimum required is ${options.minDistinctPaths}.`,
        });
      }
      if (options.maxDistinctPaths !== undefined && paths.length > options.maxDistinctPaths) {
        issues.push({
          code: 'EXCESSIVE_DISTINCT_PATHS',
          message: `Found ${paths.length} distinct paths from "${startNodeId}" to "${options.targetNodeId}"; maximum allowed is ${options.maxDistinctPaths}.`,
        });
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    unreachableNodeIds,
    ...(distinctPathsFound !== undefined ? { distinctPathsFound } : {}),
  };
}
