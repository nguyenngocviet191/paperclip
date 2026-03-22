-- SQLite Initial Schema
-- This is the initial migration for SQLite databases
-- It creates the core tables needed for the application

CREATE TABLE `companies` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'active' NOT NULL,
	`issue_prefix` text DEFAULT 'PAP' NOT NULL,
	`issue_counter` integer DEFAULT 0 NOT NULL,
	`budget_monthly_cents` integer DEFAULT 0 NOT NULL,
	`spent_monthly_cents` integer DEFAULT 0 NOT NULL,
	`require_board_approval_for_new_agents` integer DEFAULT 1 NOT NULL,
	`brand_color` text,
	`created_at` integer DEFAULT (strftime('%s', 'now') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT 0 NOT NULL,
	`image` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL REFERENCES `user`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL REFERENCES `user`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `agents` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL REFERENCES `companies`(`id`) ON UPDATE NO ACTION ON DELETE NO ACTION,
	`name` text NOT NULL,
	`role` text DEFAULT 'general' NOT NULL,
	`title` text,
	`icon` text,
	`status` text DEFAULT 'idle' NOT NULL,
	`reports_to` text REFERENCES `agents`(`id`) ON UPDATE NO ACTION ON DELETE NO ACTION,
	`capabilities` text,
	`adapter_type` text DEFAULT 'process' NOT NULL,
	`adapter_config` text DEFAULT '{}' NOT NULL,
	`runtime_config` text DEFAULT '{}' NOT NULL,
	`budget_monthly_cents` integer DEFAULT 0 NOT NULL,
	`spent_monthly_cents` integer DEFAULT 0 NOT NULL,
	`permissions` text DEFAULT '{}' NOT NULL,
	`last_heartbeat_at` integer,
	`metadata` text,
	`created_at` integer DEFAULT (strftime('%s', 'now') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `agents_company_status_idx` ON `agents` (`company_id`, `status`);
--> statement-breakpoint
CREATE INDEX `agents_company_reports_to_idx` ON `agents` (`company_id`, `reports_to`);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_issue_prefix_idx` ON `companies` (`issue_prefix`);
