/** Row shapes mirrored from the tRPC routers (api/ is server-only). */

export interface InsightRow {
  id: number;
  workspaceId: number;
  type: 'anomaly' | 'analytics' | 'narrative';
  severity: 'info' | 'warn' | 'risk';
  ruleId: string | null;
  title: string;
  summary: string | null;
  evidenceJson: unknown;
  status: 'open' | 'acknowledged';
  createdAt: Date | string;
}

export interface KgNodeRow {
  id: number;
  workspaceId: number;
  moduleKey: string;
  classIri: string;
  iri: string;
  label: string;
  propsJson: unknown;
  createdAt: Date | string;
}

export interface KgEdgeRow {
  id: number;
  workspaceId: number;
  fromNodeId: number;
  toNodeId: number;
  predicateIri: string;
  moduleKey: string | null;
  createdAt: Date | string;
}

export interface SubgraphResult {
  center: string;
  depth: number;
  nodes: KgNodeRow[];
  edges: KgEdgeRow[];
}

export interface AuditEntryRow {
  id: number;
  workspaceId: number;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string | null;
  payloadJson: unknown;
  hash: string;
  prevHash: string | null;
  createdAt: Date | string;
}
