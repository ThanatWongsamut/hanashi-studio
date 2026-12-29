CREATE TABLE `episodes` (
	`id` text PRIMARY KEY NOT NULL,
	`created` integer NOT NULL,
	`summary` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `episode_created` ON `episodes` (`created`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`action` text NOT NULL,
	`sheet_key` text,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`state` text NOT NULL,
	`status` text NOT NULL,
	`receipts` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `job_sheet_created` ON `jobs` (`sheet_key`,`created`);--> statement-breakpoint
CREATE INDEX `job_state` ON `jobs` (`state`);