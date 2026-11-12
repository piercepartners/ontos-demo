/**
 * Structural types for the Explorer page — mirror the tRPC payload shapes
 * (graph.searchNodes / getSubgraph / getNode / sparqlQuery) without importing
 * from api/ (forbidden in frontend code).
 */

export interface ExplorerNode {
  id: number;
  moduleKey: string;
  classIri: string;
  iri: string;
  label: string;
  propsJson?: unknown;
}

export interface ExplorerEdge {
  id: number;
  fromNodeId: number;
  toNodeId: number;
  predicateIri: string;
  moduleKey?: string | null;
}

export interface ExecSubgraph {
  nodes: ExplorerNode[];
  edges: ExplorerEdge[];
}

export interface ExecResult {
  columns: string[];
  rows: Record<string, unknown>[];
  subgraph: ExecSubgraph;
  intent: string;
}

export interface HistoryEntry {
  id: string;
  question: string;
  intent?: string;
  sparql?: string;
  ts: number;
  saved: boolean;
}
