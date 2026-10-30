-- DEV / DEMO ONLY. Sample data for local development and the staging preview.
-- Never run against production. Run after seed/garments.sql.
-- PINs: Owner (मालक) = 1234, Helper (मदतनीस) = 5678.

INSERT OR IGNORE INTO users (id, shop_id, name, role, pin_hash, pin_salt, created_at, updated_at, disabled_at) VALUES
('usr_owner', 'shop_stitchart', 'मालक (Owner)', 'owner',
 '84e14a4d1e5f54cddb4629497548584cfb4f0e4358cd2ce432244ab45c2e5551', '7c06c6f019ebd1db37ba03edf5f94883',
 CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000, NULL),
('usr_helper', 'shop_stitchart', 'मदतनीस (Helper)', 'staff',
 '3ee6374ca9b07beed40026d7dc7449abd174a22cf990f512c6eea0a049f6474e', 'e994ad397f7b4919f5b8381b768fb163',
 CAST(strftime('%s','now') AS INTEGER) * 1000 + 1, CAST(strftime('%s','now') AS INTEGER) * 1000, NULL);

-- now_ms - N days, written inline as (CAST(strftime('%s','now') AS INTEGER) - N*86400) * 1000
INSERT OR IGNORE INTO customers (id, shop_id, customer_no, name, name_norm, phone, area, notes, created_at, updated_at, deleted_at) VALUES
('01JSEEDC000000000000000001', 'shop_stitchart', 101, 'सुनीता पाटील', 'सुनीता पाटील', '919822012345', 'College Road', 'नेहमी पॅडेड ब्लाउज', (CAST(strftime('%s','now') AS INTEGER) - 400*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 2*86400) * 1000, NULL),
('01JSEEDC000000000000000002', 'shop_stitchart', 102, 'Priya Deshmukh', 'priya deshmukh', '919890123456', 'Gangapur Road', '', (CAST(strftime('%s','now') AS INTEGER) - 300*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 5*86400) * 1000, NULL),
('01JSEEDC000000000000000003', 'shop_stitchart', 103, 'मीनाक्षी कुलकर्णी', 'मीनाक्षी कुलकर्णी', '917020456789', 'Panchavati', '', (CAST(strftime('%s','now') AS INTEGER) - 200*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 1*86400) * 1000, NULL),
('01JSEEDC000000000000000004', 'shop_stitchart', 104, 'Anjali Jadhav', 'anjali jadhav', '918007654321', 'Indira Nagar', 'मुलगी: स्नेहा (याच नंबरवर)', (CAST(strftime('%s','now') AS INTEGER) - 90*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 10*86400) * 1000, NULL),
('01JSEEDC000000000000000005', 'shop_stitchart', 105, 'रेखा शिंदे', 'रेखा शिंदे', '919422334455', 'Cidco', '', (CAST(strftime('%s','now') AS INTEGER) - 30*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 3*86400) * 1000, NULL),
('01JSEEDC000000000000000006', 'shop_stitchart', 106, 'Kavita Wagh', 'kavita wagh', NULL, 'Satpur', 'फोन नाही', (CAST(strftime('%s','now') AS INTEGER) - 7*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 7*86400) * 1000, NULL);

INSERT OR IGNORE INTO measurements (id, shop_id, customer_id, garment_type_id, values_json, notes, taken_at, created_by, updated_at, deleted_at) VALUES
-- Sunita: two blouse sets (history) + one salwar
('01JSEEDM000000000000000001', 'shop_stitchart', '01JSEEDC000000000000000001', 'gt_blouse',
 '{"length":14,"shoulder":14.5,"chest":34,"waist":30,"armhole":16,"sleeveLen":10,"sleeveRound":11,"frontNeck":7,"backNeck":8}',
 '', (CAST(strftime('%s','now') AS INTEGER) - 400*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 400*86400) * 1000, NULL),
('01JSEEDM000000000000000002', 'shop_stitchart', '01JSEEDC000000000000000001', 'gt_blouse',
 '{"length":14.5,"shoulder":14.5,"chest":35,"waist":31,"armhole":16.5,"sleeveLen":10,"sleeveRound":11.25,"frontNeck":7,"backNeck":8.5}',
 'ब्लाउजला मागे दोरी', (CAST(strftime('%s','now') AS INTEGER) - 20*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 20*86400) * 1000, NULL),
('01JSEEDM000000000000000003', 'shop_stitchart', '01JSEEDC000000000000000001', 'gt_bottom',
 '{"length":38,"waist":30,"hip":38,"thigh":22,"knee":16,"calf":14,"mohri":7}',
 '', (CAST(strftime('%s','now') AS INTEGER) - 20*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 20*86400) * 1000, NULL),
('01JSEEDM000000000000000004', 'shop_stitchart', '01JSEEDC000000000000000002', 'gt_kurti',
 '{"length":40,"shoulder":14,"chest":34,"waist":29,"hip":38,"armhole":16,"sleeveLen":17,"sleeveRound":11,"frontNeck":6.5,"backNeck":5,"slit":12}',
 '', (CAST(strftime('%s','now') AS INTEGER) - 60*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 60*86400) * 1000, NULL),
('01JSEEDM000000000000000005', 'shop_stitchart', '01JSEEDC000000000000000003', 'gt_blouse',
 '{"length":15,"shoulder":15,"chest":38,"waist":34,"armhole":17.5,"sleeveLen":11,"sleeveRound":12.75,"frontNeck":7.5,"backNeck":9}',
 'गळा थोडा खोल', (CAST(strftime('%s','now') AS INTEGER) - 15*86400) * 1000, 'usr_helper', (CAST(strftime('%s','now') AS INTEGER) - 15*86400) * 1000, NULL),
('01JSEEDM000000000000000006', 'shop_stitchart', '01JSEEDC000000000000000004', 'gt_lehenga',
 '{"length":40,"waist":28,"hip":36}',
 '', (CAST(strftime('%s','now') AS INTEGER) - 10*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 10*86400) * 1000, NULL),
('01JSEEDM000000000000000007', 'shop_stitchart', '01JSEEDC000000000000000005', 'gt_blouse',
 '{"length":14,"shoulder":14,"chest":33,"waist":29,"armhole":15.5}',
 'बाकीचे मोजमाप पुढच्या वेळी', (CAST(strftime('%s','now') AS INTEGER) - 3*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 3*86400) * 1000, NULL);

-- Orders (used from Phase 2). Due dates are IST calendar dates: date('now', '+330 minutes', ...)
INSERT OR IGNORE INTO orders (id, shop_id, order_no, customer_id, due_date, amount, status, notes, ready_at, delivered_at, created_by, created_at, updated_at, deleted_at) VALUES
('01JSEEDR000000000000000001', 'shop_stitchart', 1, '01JSEEDC000000000000000001', date('now', '+330 minutes', '-2 days'), 1200, 'stitching', '', NULL, NULL, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 9*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 9*86400) * 1000, NULL),
('01JSEEDR000000000000000002', 'shop_stitchart', 2, '01JSEEDC000000000000000003', date('now', '+330 minutes'), 650, 'stitching', '', NULL, NULL, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 5*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 5*86400) * 1000, NULL),
('01JSEEDR000000000000000003', 'shop_stitchart', 3, '01JSEEDC000000000000000002', date('now', '+330 minutes', '-1 days'), 900, 'ready', '', (CAST(strftime('%s','now') AS INTEGER) - 1*86400) * 1000, NULL, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 8*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 1*86400) * 1000, NULL),
('01JSEEDR000000000000000004', 'shop_stitchart', 4, '01JSEEDC000000000000000004', date('now', '+330 minutes', '+5 days'), 2500, 'stitching', 'लग्नासाठी', NULL, NULL, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 2*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 2*86400) * 1000, NULL),
('01JSEEDR000000000000000005', 'shop_stitchart', 5, '01JSEEDC000000000000000005', date('now', '+330 minutes', '+3 days'), 450, 'stitching', '', NULL, NULL, 'usr_helper', (CAST(strftime('%s','now') AS INTEGER) - 1*86400) * 1000, (CAST(strftime('%s','now') AS INTEGER) - 1*86400) * 1000, NULL);

INSERT OR IGNORE INTO order_items (id, shop_id, order_id, garment_type_id, qty, amount, notes) VALUES
('01JSEEDT000000000000000001', 'shop_stitchart', '01JSEEDR000000000000000001', 'gt_blouse', 2, 1200, ''),
('01JSEEDT000000000000000002', 'shop_stitchart', '01JSEEDR000000000000000002', 'gt_blouse', 1, 650, ''),
('01JSEEDT000000000000000003', 'shop_stitchart', '01JSEEDR000000000000000003', 'gt_kurti', 1, 900, ''),
('01JSEEDT000000000000000004', 'shop_stitchart', '01JSEEDR000000000000000004', 'gt_lehenga', 1, 2500, ''),
('01JSEEDT000000000000000005', 'shop_stitchart', '01JSEEDR000000000000000005', 'gt_blouse', 1, 450, '');

INSERT OR IGNORE INTO payments (id, shop_id, order_id, amount, method, note, paid_at, created_by, updated_at, deleted_at) VALUES
('01JSEEDP000000000000000001', 'shop_stitchart', '01JSEEDR000000000000000001', 500, 'cash', '', (CAST(strftime('%s','now') AS INTEGER) - 9*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 9*86400) * 1000, NULL),
('01JSEEDP000000000000000002', 'shop_stitchart', '01JSEEDR000000000000000003', 900, 'upi', '', (CAST(strftime('%s','now') AS INTEGER) - 8*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 8*86400) * 1000, NULL),
('01JSEEDP000000000000000003', 'shop_stitchart', '01JSEEDR000000000000000004', 1000, 'upi', '', (CAST(strftime('%s','now') AS INTEGER) - 2*86400) * 1000, 'usr_owner', (CAST(strftime('%s','now') AS INTEGER) - 2*86400) * 1000, NULL);
