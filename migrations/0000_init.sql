CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`notes` text,
	`measurements` text,
	`measurements_updated_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_shop_id_phone_unique` ON `customers` (`shop_id`,`phone`);--> statement-breakpoint
CREATE INDEX `idx_customers_shop_name` ON `customers` (`shop_id`,`name`);--> statement-breakpoint
CREATE TABLE `order_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text NOT NULL,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`r2_key` text NOT NULL,
	`bytes` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text NOT NULL,
	`order_no` integer NOT NULL,
	`customer_id` text NOT NULL,
	`garment` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`design` text,
	`measurements` text NOT NULL,
	`notes` text,
	`due_date` text NOT NULL,
	`status` text DEFAULT 'received' NOT NULL,
	`assigned_user_id` text,
	`total_amount` integer,
	`advance_amount` integer,
	`wa_received_at` text,
	`wa_ready_at` text,
	`ready_at` text,
	`delivered_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assigned_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_shop_id_order_no_unique` ON `orders` (`shop_id`,`order_no`);--> statement-breakpoint
CREATE INDEX `idx_orders_shop_status_due` ON `orders` (`shop_id`,`status`,`due_date`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`shop_id` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shops` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner_name` text NOT NULL,
	`phone` text NOT NULL,
	`address` text,
	`language` text DEFAULT 'mr' NOT NULL,
	`unit` text DEFAULT 'in' NOT NULL,
	`uses_payments` integer DEFAULT 1 NOT NULL,
	`next_order_no` integer DEFAULT 1001 NOT NULL,
	`plan` text DEFAULT 'trial' NOT NULL,
	`trial_ends_at` text NOT NULL,
	`paid_until` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`pin_hash` text NOT NULL,
	`pin_salt` text NOT NULL,
	`role` text DEFAULT 'owner' NOT NULL,
	`failed_attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_phone_unique` ON `users` (`phone`);