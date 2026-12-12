CREATE TABLE `error_log` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text,
	`source` text NOT NULL,
	`route` text NOT NULL,
	`name` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_error_log_at` ON `error_log` (`at`);--> statement-breakpoint
ALTER TABLE `sessions` ADD `last_seen_at` text;--> statement-breakpoint
CREATE INDEX `idx_audit_at` ON `audit_log` (`at`);