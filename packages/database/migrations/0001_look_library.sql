CREATE TABLE `library_images` (
	`hash` text PRIMARY KEY NOT NULL,
	`png` blob NOT NULL
);
--> statement-breakpoint
CREATE TABLE `library_items` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`updated` integer NOT NULL,
	`detail` text NOT NULL,
	`thumbnail` text,
	`content` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `library_items_key_unique` ON `library_items` (`key`);--> statement-breakpoint
CREATE TABLE `library_links` (
	`item` text NOT NULL,
	`image` text NOT NULL,
	PRIMARY KEY(`item`, `image`),
	FOREIGN KEY (`item`) REFERENCES `library_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`image`) REFERENCES `library_images`(`hash`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `library_image_uses` ON `library_links` (`image`);