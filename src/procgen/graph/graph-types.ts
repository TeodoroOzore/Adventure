/**
 * Generic directed/undirected combinatorial graph contracts for geography,
 * quest/sub-quest networks, and social/faction webs.
 */

export type GraphDirectionMode = 'DIRECTED' | 'UNDIRECTED';

export interface GraphNode<TData = unknown> {
  readonly id: string;
  readonly kind: string;
  readonly tags: readonly string[];
  readonly data: TData;
}

export interface GraphEdge<TEdgeData = unknown> {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly weight: number;
  readonly kind: string;
  readonly bidirectional?: boolean;
  readonly data: TEdgeData;
}

export interface ProceduralGraph<TNodeData = unknown, TEdgeData = unknown> {
  readonly id: string;
  readonly directionMode: GraphDirectionMode;
  readonly nodes: readonly GraphNode<TNodeData>[];
  readonly edges: readonly GraphEdge<TEdgeData>[];
}

export type QuestNodeRole =
  | 'ENTRY'
  | 'MAIN_OBJECTIVE'
  | 'SUB_QUEST'
  | 'SECONDARY_OBJECTIVE'
  | 'DERIVED_OBJECTIVE'
  | 'TRANSIT';

export interface QuestNodeData {
  readonly role: QuestNodeRole;
  readonly optional: boolean;
  readonly unlocksOrAltersNodeIds: readonly string[];
  readonly planeId?: string;
}

export interface GraphValidationIssue {
  readonly code:
    | 'DUPLICATE_NODE_ID'
    | 'DUPLICATE_EDGE_ID'
    | 'DANGLING_EDGE_ENDPOINT'
    | 'NEGATIVE_EDGE_WEIGHT'
    | 'DISCONNECTED_NODE'
    | 'INSUFFICIENT_DISTINCT_PATHS'
    | 'EXCESSIVE_DISTINCT_PATHS'
    | 'CYCLE_DETECTED'
    | 'MISSING_START_NODE'
    | 'MISSING_TARGET_NODE';
  readonly message: string;
  readonly nodeId?: string;
  readonly edgeId?: string;
}

export interface GraphValidationResult {
  readonly valid: boolean;
  readonly issues: readonly GraphValidationIssue[];
  readonly unreachableNodeIds: readonly string[];
  readonly distinctPathsFound?: number;
}

export interface ShortestPathResult {
  readonly reachable: boolean;
  readonly nodeIds: readonly string[];
  readonly totalWeight: number;
}
