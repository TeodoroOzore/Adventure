import type { GraphDirectionMode, GraphEdge, GraphNode, ProceduralGraph } from './graph-types.js';

export function createEmptyGraph<TNodeData = unknown, TEdgeData = unknown>(
  id: string,
  directionMode: GraphDirectionMode = 'UNDIRECTED',
): ProceduralGraph<TNodeData, TEdgeData> {
  return {
    id,
    directionMode,
    nodes: [],
    edges: [],
  };
}

export function addGraphNode<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  node: GraphNode<TNodeData>,
): ProceduralGraph<TNodeData, TEdgeData> {
  return {
    ...graph,
    nodes: [...graph.nodes, node],
  };
}

export function addGraphEdge<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  edge: GraphEdge<TEdgeData>,
): ProceduralGraph<TNodeData, TEdgeData> {
  return {
    ...graph,
    edges: [...graph.edges, edge],
  };
}

export function getGraphNodeById<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
  nodeId: string,
): GraphNode<TNodeData> | undefined {
  return graph.nodes.find((node) => node.id === nodeId);
}

export function buildAdjacencyList<TNodeData, TEdgeData>(
  graph: ProceduralGraph<TNodeData, TEdgeData>,
): ReadonlyMap<string, readonly { readonly to: string; readonly edge: GraphEdge<TEdgeData> }[]> {
  const adjacency = new Map<
    string,
    Array<{ readonly to: string; readonly edge: GraphEdge<TEdgeData> }>
  >();

  for (const node of graph.nodes) {
    adjacency.set(node.id, []);
  }

  for (const edge of graph.edges) {
    const fromList = adjacency.get(edge.from);
    if (fromList !== undefined) {
      fromList.push({ to: edge.to, edge });
    }
    const isBidirectional = graph.directionMode === 'UNDIRECTED' || edge.bidirectional === true;
    if (isBidirectional) {
      const toList = adjacency.get(edge.to);
      if (toList !== undefined) {
        toList.push({ to: edge.from, edge });
      }
    }
  }

  return adjacency;
}
