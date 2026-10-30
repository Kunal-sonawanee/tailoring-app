-- Shop + garment types. Safe to run on every environment (INSERT OR IGNORE).
-- Garment fields are DATA: the owner will edit them in Settings (Phase 4).
INSERT OR IGNORE INTO shops (id, name, name_mr, phone, default_lang, settings_json, created_at)
VALUES ('shop_stitchart', 'The Stitch Art', 'द स्टिच आर्ट', NULL, 'mr', '{}', CAST(strftime('%s','now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO garment_types (id, shop_id, key, label_mr, label_hi, label_en, fields_json, sort_order, active, updated_at)
VALUES ('gt_blouse', 'shop_stitchart', 'blouse', 'ब्लाउज', 'ब्लाउज', 'Blouse',
  '[{"key":"length","label_mr":"लांबी","label_hi":"लंबाई","label_en":"Length"},{"key":"shoulder","label_mr":"खांदा","label_hi":"कंधा","label_en":"Shoulder"},{"key":"chest","label_mr":"छाती","label_hi":"छाती","label_en":"Chest"},{"key":"waist","label_mr":"कंबर","label_hi":"कमर","label_en":"Waist"},{"key":"armhole","label_mr":"बगल (आर्महोल)","label_hi":"बगल (आर्महोल)","label_en":"Armhole"},{"key":"sleeveLen","label_mr":"बाहीची लांबी","label_hi":"आस्तीन लंबाई","label_en":"Sleeve length"},{"key":"sleeveRound","label_mr":"बाहीचा गोल","label_hi":"आस्तीन गोलाई","label_en":"Sleeve round"},{"key":"frontNeck","label_mr":"पुढचा गळा","label_hi":"आगे का गला","label_en":"Front neck"},{"key":"backNeck","label_mr":"मागचा गळा","label_hi":"पीछे का गला","label_en":"Back neck"}]',
  1, 1, CAST(strftime('%s','now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO garment_types (id, shop_id, key, label_mr, label_hi, label_en, fields_json, sort_order, active, updated_at)
VALUES ('gt_kurti', 'shop_stitchart', 'kurti', 'कुर्ती / ड्रेस', 'कुर्ती / ड्रेस', 'Kurti / Dress',
  '[{"key":"length","label_mr":"लांबी","label_hi":"लंबाई","label_en":"Length"},{"key":"shoulder","label_mr":"खांदा","label_hi":"कंधा","label_en":"Shoulder"},{"key":"chest","label_mr":"छाती","label_hi":"छाती","label_en":"Chest"},{"key":"waist","label_mr":"कंबर","label_hi":"कमर","label_en":"Waist"},{"key":"hip","label_mr":"सीट (हिप)","label_hi":"हिप (सीट)","label_en":"Hip"},{"key":"armhole","label_mr":"बगल (आर्महोल)","label_hi":"बगल (आर्महोल)","label_en":"Armhole"},{"key":"sleeveLen","label_mr":"बाहीची लांबी","label_hi":"आस्तीन लंबाई","label_en":"Sleeve length"},{"key":"sleeveRound","label_mr":"बाहीचा गोल","label_hi":"आस्तीन गोलाई","label_en":"Sleeve round"},{"key":"frontNeck","label_mr":"पुढचा गळा","label_hi":"आगे का गला","label_en":"Front neck"},{"key":"backNeck","label_mr":"मागचा गळा","label_hi":"पीछे का गला","label_en":"Back neck"},{"key":"slit","label_mr":"बाजूचा कट","label_hi":"साइड कट","label_en":"Side slit"}]',
  2, 1, CAST(strftime('%s','now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO garment_types (id, shop_id, key, label_mr, label_hi, label_en, fields_json, sort_order, active, updated_at)
VALUES ('gt_bottom', 'shop_stitchart', 'bottom', 'सलवार / पँट', 'सलवार / पैंट', 'Salwar / Pant',
  '[{"key":"length","label_mr":"लांबी","label_hi":"लंबाई","label_en":"Length"},{"key":"waist","label_mr":"कंबर","label_hi":"कमर","label_en":"Waist"},{"key":"hip","label_mr":"सीट (हिप)","label_hi":"हिप (सीट)","label_en":"Hip"},{"key":"thigh","label_mr":"मांडी","label_hi":"जांघ","label_en":"Thigh"},{"key":"knee","label_mr":"गुडघा","label_hi":"घुटना","label_en":"Knee"},{"key":"calf","label_mr":"पोटरी","label_hi":"पिंडली","label_en":"Calf"},{"key":"mohri","label_mr":"पायाची मोरी","label_hi":"मोहरी","label_en":"Bottom opening"}]',
  3, 1, CAST(strftime('%s','now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO garment_types (id, shop_id, key, label_mr, label_hi, label_en, fields_json, sort_order, active, updated_at)
VALUES ('gt_lehenga', 'shop_stitchart', 'lehenga', 'लेहेंगा / परकर', 'लहंगा / घाघरा', 'Lehenga / Skirt',
  '[{"key":"length","label_mr":"लांबी","label_hi":"लंबाई","label_en":"Length"},{"key":"waist","label_mr":"कंबर","label_hi":"कमर","label_en":"Waist"},{"key":"hip","label_mr":"सीट (हिप)","label_hi":"हिप (सीट)","label_en":"Hip"}]',
  4, 1, CAST(strftime('%s','now') AS INTEGER) * 1000);

