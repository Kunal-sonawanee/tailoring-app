ALTER TABLE `order_photos` ADD `item_id` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `items` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
-- Copy each existing order's single garment into the new items list. "other" becomes a named custom garment.
UPDATE `orders` SET `items` = json_array(json_object(
  'id', lower(hex(randomblob(16))),
  'garment', CASE `garment` WHEN 'other' THEN 'custom' ELSE `garment` END,
  'name', CASE `garment` WHEN 'other' THEN 'Other' ELSE NULL END,
  'quantity', `quantity`,
  'design', json(coalesce(`design`, '{}')),
  'color', NULL,
  'measurements', json(`measurements`)
));
