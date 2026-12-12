DROP INDEX `customers_shop_id_phone_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `customers_shop_id_phone_unique` ON `customers` (`shop_id`,`phone`) WHERE "customers"."phone" <> '';