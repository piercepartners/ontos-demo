import { relations } from "drizzle-orm";
import {
  workspaces,
  ontologyModules,
  ontologyClasses,
  ontologyProperties,
  ontologyVersions,
  kgNodes,
  kgEdges,
  insights,
  auditLog,
  graphSnapshots,
  twinStateLog,
} from "./schema";

export const workspacesRelations = relations(workspaces, ({ many }) => ({
  modules: many(ontologyModules),
  nodes: many(kgNodes),
  edges: many(kgEdges),
  insights: many(insights),
  audit: many(auditLog),
  snapshots: many(graphSnapshots),
}));

export const ontologyModulesRelations = relations(
  ontologyModules,
  ({ one, many }) => ({
    workspace: one(workspaces, {
      fields: [ontologyModules.workspaceId],
      references: [workspaces.id],
    }),
    classes: many(ontologyClasses),
    properties: many(ontologyProperties),
    versions: many(ontologyVersions),
  }),
);

export const ontologyClassesRelations = relations(
  ontologyClasses,
  ({ one, many }) => ({
    module: one(ontologyModules, {
      fields: [ontologyClasses.moduleId],
      references: [ontologyModules.id],
    }),
    properties: many(ontologyProperties),
  }),
);

export const ontologyPropertiesRelations = relations(
  ontologyProperties,
  ({ one }) => ({
    module: one(ontologyModules, {
      fields: [ontologyProperties.moduleId],
      references: [ontologyModules.id],
    }),
  }),
);

export const kgNodesRelations = relations(kgNodes, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [kgNodes.workspaceId],
    references: [workspaces.id],
  }),
  outgoing: many(kgEdges, { relationName: "from" }),
  incoming: many(kgEdges, { relationName: "to" }),
  stateLog: many(twinStateLog),
}));

export const kgEdgesRelations = relations(kgEdges, ({ one }) => ({
  from: one(kgNodes, {
    fields: [kgEdges.fromNodeId],
    references: [kgNodes.id],
    relationName: "from",
  }),
  to: one(kgNodes, {
    fields: [kgEdges.toNodeId],
    references: [kgNodes.id],
    relationName: "to",
  }),
}));

export const twinStateLogRelations = relations(twinStateLog, ({ one }) => ({
  node: one(kgNodes, {
    fields: [twinStateLog.nodeId],
    references: [kgNodes.id],
  }),
}));
