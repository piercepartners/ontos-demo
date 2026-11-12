CREATE TABLE `audit_chain_lock` (
	`id` tinyint unsigned NOT NULL,
	CONSTRAINT `audit_chain_lock_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`workspaceId` bigint unsigned NOT NULL,
	`actorLabel` varchar(255) NOT NULL,
	`action` varchar(255) NOT NULL,
	`entityType` varchar(128) NOT NULL,
	`entityId` varchar(255),
	`payloadJson` json,
	`hash` varchar(64) NOT NULL,
	`prevHash` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `graph_dirty` (
	`workspaceId` bigint unsigned NOT NULL,
	`subjectKind` enum('node','incoming','class','property','workspace') NOT NULL,
	`subjectId` bigint unsigned NOT NULL,
	`version` bigint unsigned NOT NULL,
	CONSTRAINT `graph_dirty_workspaceId_subjectKind_subjectId_pk` PRIMARY KEY(`workspaceId`,`subjectKind`,`subjectId`)
);
--> statement-breakpoint
CREATE TABLE `graph_snapshots` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`workspaceId` bigint unsigned NOT NULL,
	`label` varchar(64) NOT NULL,
	`statsJson` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `graph_snapshots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `graph_versions` (
	`workspaceId` bigint unsigned NOT NULL,
	`version` bigint unsigned NOT NULL DEFAULT 0,
	`epoch` char(36) NOT NULL,
	`minRetainedVersion` bigint unsigned NOT NULL DEFAULT 0,
	`projectedVersion` bigint unsigned NOT NULL DEFAULT 0,
	`projectedAt` timestamp(3),
	CONSTRAINT `graph_versions_workspaceId` PRIMARY KEY(`workspaceId`)
);
--> statement-breakpoint
CREATE TABLE `insights` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`workspaceId` bigint unsigned NOT NULL,
	`type` enum('anomaly','analytics','narrative') NOT NULL,
	`severity` enum('info','warn','risk') NOT NULL,
	`ruleId` varchar(128),
	`title` varchar(512) NOT NULL,
	`summary` text,
	`evidenceJson` json,
	`status` enum('open','acknowledged') NOT NULL DEFAULT 'open',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `insights_id` PRIMARY KEY(`id`),
	CONSTRAINT `insights_ws_rule` UNIQUE(`workspaceId`,`ruleId`)
);
--> statement-breakpoint
CREATE TABLE `kg_edges` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`workspaceId` bigint unsigned NOT NULL,
	`fromNodeId` bigint unsigned NOT NULL,
	`toNodeId` bigint unsigned NOT NULL,
	`predicateIri` varchar(512) NOT NULL,
	`moduleKey` varchar(64),
	`deletedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `kg_edges_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kg_nodes` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`workspaceId` bigint unsigned NOT NULL,
	`moduleKey` varchar(64) NOT NULL,
	`classIri` varchar(512) NOT NULL,
	`iri` varchar(512) NOT NULL,
	`label` varchar(512) NOT NULL,
	`propsJson` json,
	`deletedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `kg_nodes_id` PRIMARY KEY(`id`),
	CONSTRAINT `kg_nodes_ws_iri` UNIQUE(`workspaceId`,`iri`)
);
--> statement-breakpoint
CREATE TABLE `ontology_classes` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`moduleId` bigint unsigned NOT NULL,
	`iri` varchar(512) NOT NULL,
	`label` varchar(255) NOT NULL,
	`parentId` bigint unsigned,
	`definition` text,
	`isCustom` boolean NOT NULL DEFAULT false,
	`deprecated` boolean NOT NULL DEFAULT false,
	`shaclJson` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ontology_classes_id` PRIMARY KEY(`id`),
	CONSTRAINT `ontology_classes_module_iri` UNIQUE(`moduleId`,`iri`)
);
--> statement-breakpoint
CREATE TABLE `ontology_modules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`workspaceId` bigint unsigned NOT NULL,
	`key` varchar(64) NOT NULL,
	`name` varchar(255) NOT NULL,
	`prefix` varchar(32) NOT NULL,
	`color` varchar(32) NOT NULL,
	`version` varchar(32) NOT NULL,
	`status` enum('active','draft','deprecated') NOT NULL DEFAULT 'active',
	`description` text,
	`documentation` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ontology_modules_id` PRIMARY KEY(`id`),
	CONSTRAINT `ontology_modules_ws_key` UNIQUE(`workspaceId`,`key`)
);
--> statement-breakpoint
CREATE TABLE `ontology_properties` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`moduleId` bigint unsigned NOT NULL,
	`iri` varchar(512) NOT NULL,
	`label` varchar(255) NOT NULL,
	`kind` enum('object','datatype') NOT NULL,
	`domainClassId` bigint unsigned,
	`rangeClassId` bigint unsigned,
	`rangeDatatype` varchar(128),
	`cardinality` varchar(32),
	`definition` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ontology_properties_id` PRIMARY KEY(`id`),
	CONSTRAINT `ontology_properties_module_iri` UNIQUE(`moduleId`,`iri`)
);
--> statement-breakpoint
CREATE TABLE `ontology_versions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`moduleId` bigint unsigned NOT NULL,
	`version` varchar(32) NOT NULL,
	`changelog` text,
	`diffJson` json,
	`publishedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ontology_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `twin_state_log` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`nodeId` bigint unsigned NOT NULL,
	`key` varchar(64) NOT NULL,
	`valueNum` double,
	`valueText` varchar(255),
	`unit` varchar(32),
	`recordedAt` timestamp NOT NULL,
	CONSTRAINT `twin_state_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workspaces` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`plan` varchar(64) NOT NULL DEFAULT 'enterprise',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `workspaces_id` PRIMARY KEY(`id`),
	CONSTRAINT `workspaces_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
ALTER TABLE `audit_log` ADD CONSTRAINT `audit_log_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `graph_dirty` ADD CONSTRAINT `graph_dirty_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `graph_snapshots` ADD CONSTRAINT `graph_snapshots_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `graph_versions` ADD CONSTRAINT `graph_versions_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `insights` ADD CONSTRAINT `insights_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `kg_edges` ADD CONSTRAINT `kg_edges_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `kg_edges` ADD CONSTRAINT `kg_edges_fromNodeId_kg_nodes_id_fk` FOREIGN KEY (`fromNodeId`) REFERENCES `kg_nodes`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `kg_edges` ADD CONSTRAINT `kg_edges_toNodeId_kg_nodes_id_fk` FOREIGN KEY (`toNodeId`) REFERENCES `kg_nodes`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `kg_nodes` ADD CONSTRAINT `kg_nodes_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ontology_classes` ADD CONSTRAINT `ontology_classes_moduleId_ontology_modules_id_fk` FOREIGN KEY (`moduleId`) REFERENCES `ontology_modules`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ontology_modules` ADD CONSTRAINT `ontology_modules_workspaceId_workspaces_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ontology_properties` ADD CONSTRAINT `ontology_properties_moduleId_ontology_modules_id_fk` FOREIGN KEY (`moduleId`) REFERENCES `ontology_modules`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ontology_versions` ADD CONSTRAINT `ontology_versions_moduleId_ontology_modules_id_fk` FOREIGN KEY (`moduleId`) REFERENCES `ontology_modules`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `twin_state_log` ADD CONSTRAINT `twin_state_log_nodeId_kg_nodes_id_fk` FOREIGN KEY (`nodeId`) REFERENCES `kg_nodes`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `audit_log_ws` ON `audit_log` (`workspaceId`,`id`);--> statement-breakpoint
CREATE INDEX `graph_dirty_ws_version` ON `graph_dirty` (`workspaceId`,`version`);--> statement-breakpoint
CREATE INDEX `kg_edges_ws_from` ON `kg_edges` (`workspaceId`,`fromNodeId`);--> statement-breakpoint
CREATE INDEX `kg_edges_ws_to` ON `kg_edges` (`workspaceId`,`toNodeId`);--> statement-breakpoint
CREATE INDEX `kg_edges_ws_predicate` ON `kg_edges` (`workspaceId`,`predicateIri`);--> statement-breakpoint
CREATE INDEX `kg_nodes_ws_class` ON `kg_nodes` (`workspaceId`,`classIri`);--> statement-breakpoint
CREATE INDEX `kg_nodes_ws_module` ON `kg_nodes` (`workspaceId`,`moduleKey`);--> statement-breakpoint
CREATE INDEX `twin_state_log_node_key_time` ON `twin_state_log` (`nodeId`,`key`,`recordedAt`);