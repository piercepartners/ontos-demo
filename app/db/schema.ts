import {
  mysqlTable,
  mysqlEnum,
  varchar,
  char,
  text,
  timestamp,
  bigint,
  tinyint,
  double,
  boolean,
  json,
  index,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

export const workspaces = mysqlTable("workspaces", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  plan: varchar("plan", { length: 64 }).notNull().default("enterprise"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Workspace = typeof workspaces.$inferSelect;

export const ontologyModules = mysqlTable(
  "ontology_modules",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    key: varchar("key", { length: 64 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    prefix: varchar("prefix", { length: 32 }).notNull(),
    color: varchar("color", { length: 32 }).notNull(),
    version: varchar("version", { length: 32 }).notNull(),
    status: mysqlEnum("status", ["active", "draft", "deprecated"])
      .notNull()
      .default("active"),
    description: text("description"),
    documentation: text("documentation"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("ontology_modules_ws_key").on(table.workspaceId, table.key)],
);
export type OntologyModule = typeof ontologyModules.$inferSelect;

export const ontologyClasses = mysqlTable(
  "ontology_classes",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    moduleId: bigint("moduleId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => ontologyModules.id, { onDelete: "cascade" }),
    iri: varchar("iri", { length: 512 }).notNull(),
    label: varchar("label", { length: 255 }).notNull(),
    parentId: bigint("parentId", { mode: "number", unsigned: true }),
    definition: text("definition"),
    isCustom: boolean("isCustom").notNull().default(false),
    deprecated: boolean("deprecated").notNull().default(false),
    shaclJson: json("shaclJson"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("ontology_classes_module_iri").on(table.moduleId, table.iri)],
);
export type OntologyClass = typeof ontologyClasses.$inferSelect;

export const ontologyProperties = mysqlTable(
  "ontology_properties",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    moduleId: bigint("moduleId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => ontologyModules.id, { onDelete: "cascade" }),
    iri: varchar("iri", { length: 512 }).notNull(),
    label: varchar("label", { length: 255 }).notNull(),
    kind: mysqlEnum("kind", ["object", "datatype"]).notNull(),
    domainClassId: bigint("domainClassId", { mode: "number", unsigned: true }),
    rangeClassId: bigint("rangeClassId", { mode: "number", unsigned: true }),
    rangeDatatype: varchar("rangeDatatype", { length: 128 }),
    cardinality: varchar("cardinality", { length: 32 }),
    definition: text("definition"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ontology_properties_module_iri").on(table.moduleId, table.iri),
  ],
);
export type OntologyProperty = typeof ontologyProperties.$inferSelect;

export const ontologyVersions = mysqlTable("ontology_versions", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  moduleId: bigint("moduleId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => ontologyModules.id, { onDelete: "cascade" }),
  version: varchar("version", { length: 32 }).notNull(),
  changelog: text("changelog"),
  diffJson: json("diffJson"),
  publishedAt: timestamp("publishedAt").defaultNow().notNull(),
});
export type OntologyVersion = typeof ontologyVersions.$inferSelect;

export const kgNodes = mysqlTable(
  "kg_nodes",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    moduleKey: varchar("moduleKey", { length: 64 }).notNull(),
    classIri: varchar("classIri", { length: 512 }).notNull(),
    iri: varchar("iri", { length: 512 }).notNull(),
    label: varchar("label", { length: 512 }).notNull(),
    propsJson: json("propsJson"),
    deletedAt: timestamp("deletedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("kg_nodes_ws_iri").on(table.workspaceId, table.iri),
    index("kg_nodes_ws_class").on(table.workspaceId, table.classIri),
    index("kg_nodes_ws_module").on(table.workspaceId, table.moduleKey),
  ],
);
export type KgNode = typeof kgNodes.$inferSelect;

export const kgEdges = mysqlTable(
  "kg_edges",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    fromNodeId: bigint("fromNodeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => kgNodes.id, { onDelete: "cascade" }),
    toNodeId: bigint("toNodeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => kgNodes.id, { onDelete: "cascade" }),
    predicateIri: varchar("predicateIri", { length: 512 }).notNull(),
    moduleKey: varchar("moduleKey", { length: 64 }),
    deletedAt: timestamp("deletedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("kg_edges_ws_from").on(table.workspaceId, table.fromNodeId),
    index("kg_edges_ws_to").on(table.workspaceId, table.toNodeId),
    index("kg_edges_ws_predicate").on(table.workspaceId, table.predicateIri),
  ],
);
export type KgEdge = typeof kgEdges.$inferSelect;

export const insights = mysqlTable(
  "insights",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    type: mysqlEnum("type", ["anomaly", "analytics", "narrative"]).notNull(),
    severity: mysqlEnum("severity", ["info", "warn", "risk"]).notNull(),
    ruleId: varchar("ruleId", { length: 128 }),
    title: varchar("title", { length: 512 }).notNull(),
    summary: text("summary"),
    evidenceJson: json("evidenceJson"),
    status: mysqlEnum("status", ["open", "acknowledged"])
      .notNull()
      .default("open"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("insights_ws_rule").on(table.workspaceId, table.ruleId)],
);
export type Insight = typeof insights.$inferSelect;

export const auditLog = mysqlTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    actorLabel: varchar("actorLabel", { length: 255 }).notNull(),
    action: varchar("action", { length: 255 }).notNull(),
    entityType: varchar("entityType", { length: 128 }).notNull(),
    entityId: varchar("entityId", { length: 255 }),
    payloadJson: json("payloadJson"),
    hash: varchar("hash", { length: 64 }).notNull(),
    prevHash: varchar("prevHash", { length: 64 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("audit_log_ws").on(table.workspaceId, table.id)],
);
export type AuditEntry = typeof auditLog.$inferSelect;

export const auditChainLock = mysqlTable("audit_chain_lock", {
  id: tinyint("id", { unsigned: true }).primaryKey(),
});

export const graphVersions = mysqlTable("graph_versions", {
  workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  version: bigint("version", { mode: "number", unsigned: true }).notNull().default(0),
  epoch: char("epoch", { length: 36 }).notNull(),
  minRetainedVersion: bigint("minRetainedVersion", { mode: "number", unsigned: true }).notNull().default(0),
  projectedVersion: bigint("projectedVersion", { mode: "number", unsigned: true }).notNull().default(0),
  projectedAt: timestamp("projectedAt", { fsp: 3 }),
});
export type GraphVersion = typeof graphVersions.$inferSelect;

export const graphDirty = mysqlTable(
  "graph_dirty",
  {
    workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    subjectKind: mysqlEnum("subjectKind", ["node", "incoming", "class", "property", "workspace"]).notNull(),
    subjectId: bigint("subjectId", { mode: "number", unsigned: true }).notNull(),
    version: bigint("version", { mode: "number", unsigned: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.subjectKind, table.subjectId] }),
    index("graph_dirty_ws_version").on(table.workspaceId, table.version),
  ],
);
export type GraphDirtyRow = typeof graphDirty.$inferSelect;

export const twinStateLog = mysqlTable(
  "twin_state_log",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    nodeId: bigint("nodeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => kgNodes.id, { onDelete: "cascade" }),
    key: varchar("key", { length: 64 }).notNull(),
    valueNum: double("valueNum"),
    valueText: varchar("valueText", { length: 255 }),
    unit: varchar("unit", { length: 32 }),
    recordedAt: timestamp("recordedAt").notNull(),
  },
  (table) => [
    index("twin_state_log_node_key_time").on(
      table.nodeId,
      table.key,
      table.recordedAt,
    ),
  ],
);
export type TwinStateLogEntry = typeof twinStateLog.$inferSelect;

export const graphSnapshots = mysqlTable("graph_snapshots", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  workspaceId: bigint("workspaceId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 64 }).notNull(),
  statsJson: json("statsJson"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type GraphSnapshot = typeof graphSnapshots.$inferSelect;
