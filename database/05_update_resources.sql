-- ============================================================================
-- Smart Campus Resource & Lab Booking System
-- Safe Live Update Script: 5 Grouped Categories & 22 University Resources
-- Target Database: smart_campus_db
-- Run this script in MySQL Workbench (File -> Open SQL Script -> Execute).
-- ============================================================================

USE smart_campus_db;

SET SQL_SAFE_UPDATES = 0;
SET FOREIGN_KEY_CHECKS = 0;

START TRANSACTION;

-- ----------------------------------------------------------------------------
-- 1. Upsert the 5 Grouped Categories in RESOURCE_TYPE
-- ----------------------------------------------------------------------------
INSERT INTO RESOURCE_TYPE (resource_type_id, type_name, description) VALUES
(1, 'Labs',                   'University computer, AI, IoT, and robotics laboratories'),
(2, 'Rooms & Halls',          'Auditoriums, seminar halls, conference rooms, and study spaces'),
(3, 'Projectors & Displays',  'Portable projectors, smart boards, and projection screens'),
(4, 'Speakers & Mics',        'PA systems, Bluetooth speakers, and wireless microphones'),
(5, 'Hardware & Media Kits',  'DSLR camera kits, tripods, and Arduino electronics kits')
ON DUPLICATE KEY UPDATE
    type_name   = VALUES(type_name),
    description = VALUES(description);

-- ----------------------------------------------------------------------------
-- 2. Upsert the 15 Short Locations in LOCATION
-- ----------------------------------------------------------------------------
INSERT INTO LOCATION (location_id, building_name, floor_number, room_number, campus, capacity) VALUES
(1,  'Block A',                   NULL, '101', 'Main Campus', 60),
(2,  'Block A',                   NULL, '102', 'Main Campus', 60),
(3,  'Block B',                   NULL, '204', 'Main Campus', 40),
(4,  'Block C',                   NULL, '302', 'Main Campus', 30),
(5,  'Block C',                   NULL, '305', 'Main Campus', 25),
(6,  'Main Block · Ground Floor', NULL, NULL,  'Main Campus', 300),
(7,  'Block B',                   1,    NULL,  'Main Campus', 120),
(8,  'Block B',                   2,    NULL,  'Main Campus', 80),
(9,  'Admin Block',               1,    NULL,  'Main Campus', 20),
(10, 'Library',                   2,    NULL,  'Main Campus', 8),
(11, 'AV Store · Block A',        NULL, NULL,  'Main Campus', 10),
(12, 'Block B',                   NULL, '201', 'Main Campus', 40),
(13, 'Main Block · AV Room',      NULL, NULL,  'Main Campus', 10),
(14, 'Media Room · Block B',      NULL, NULL,  'Main Campus', 15),
(15, 'IoT Lab',                   NULL, '302', 'Main Campus', 30)
ON DUPLICATE KEY UPDATE
    building_name = VALUES(building_name),
    floor_number  = VALUES(floor_number),
    room_number   = VALUES(room_number),
    campus        = VALUES(campus),
    capacity      = VALUES(capacity);

-- ----------------------------------------------------------------------------
-- 3. Preserve Existing Booking/Maintenance/Usage History for IDs > 22
--    Remap old resource_id 23 -> 5, 24 -> 4, 25 -> 22 before pruning > 22.
-- ----------------------------------------------------------------------------
UPDATE IGNORE BOOKING_ITEM SET resource_id = 5  WHERE resource_id = 23;
UPDATE IGNORE BOOKING_ITEM SET resource_id = 4  WHERE resource_id = 24;
UPDATE IGNORE BOOKING_ITEM SET resource_id = 22 WHERE resource_id = 25;
DELETE FROM BOOKING_ITEM WHERE resource_id > 22;

UPDATE MAINTENANCE SET resource_id = 5  WHERE resource_id = 23;
UPDATE MAINTENANCE SET resource_id = 4  WHERE resource_id = 24;
UPDATE MAINTENANCE SET resource_id = 22 WHERE resource_id = 25;
DELETE FROM MAINTENANCE WHERE resource_id > 22;

UPDATE USAGE_LOG SET resource_id = 5  WHERE resource_id = 23;
UPDATE USAGE_LOG SET resource_id = 4  WHERE resource_id = 24;
UPDATE USAGE_LOG SET resource_id = 22 WHERE resource_id = 25;
DELETE FROM USAGE_LOG WHERE resource_id > 22;

-- ----------------------------------------------------------------------------
-- 4. Upsert the 22 Realistic University Resources in RESOURCE
-- ----------------------------------------------------------------------------
INSERT INTO RESOURCE (resource_id, resource_code, resource_name, resource_type_id, location_id, capacity, status, description) VALUES
-- Labs
(1,  'LAB-CMP-01', 'Computer Lab 1',              1, 1,  60,  'available',         NULL),
(2,  'LAB-CMP-02', 'Computer Lab 2',              1, 2,  60,  'available',         NULL),
(3,  'LAB-AID-01', 'AI & Data Science Lab',       1, 3,  40,  'available',         NULL),
(4,  'LAB-IOT-01', 'Electronics & IoT Lab',       1, 4,  30,  'available',         NULL),
(5,  'LAB-ROB-01', 'Robotics Lab',                1, 5,  25,  'under_maintenance', NULL),
-- Rooms & Halls
(6,  'RM-AUD-01',  'Main Auditorium',             2, 6,  300, 'available',         NULL),
(7,  'RM-SEM-01',  'Seminar Hall A',              2, 7,  120, 'available',         NULL),
(8,  'RM-SEM-02',  'Seminar Hall B',              2, 8,  80,  'available',         NULL),
(9,  'RM-CNF-01',  'Conference Room 1',           2, 9,  20,  'available',         NULL),
(10, 'RM-LIB-01',  'Library Study Room 1',        2, 10, 8,   'available',         NULL),
-- Projectors & Displays
(11, 'AV-PRJ-01',  'Portable Projector 1',        3, 11, 1,   'available',         'HDMI / VGA'),
(12, 'AV-PRJ-02',  'Portable Projector 2',        3, 11, 1,   'under_maintenance', 'HDMI / Wireless'),
(13, 'AV-SBD-01',  'Interactive Smart Board',     3, 12, 1,   'retired',           'Touch Display'),
(14, 'AV-SCR-01',  'Foldable Projection Screen',  3, 11, 1,   'available',         '100-inch'),
-- Speakers & Mics
(15, 'AV-SPK-01',  'Portable Bluetooth Speaker',  4, 11, 1,   'available',         'Battery / 100W'),
(16, 'AV-SPK-02',  'PA Speaker System',           4, 13, 1,   'available',         'Dual Speaker + Stand'),
(17, 'AV-MIC-01',  'Wireless Handheld Mic 1',     4, 11, 1,   'available',         'UHF Wireless'),
(18, 'AV-MIC-02',  'Wireless Handheld Mic 2',     4, 11, 1,   'available',         'UHF Wireless'),
(19, 'AV-MIC-03',  'Collar / Lapel Mic',          4, 11, 1,   'available',         'Clip-on Wireless'),
-- Hardware & Media Kits
(20, 'KIT-CAM-01', 'DSLR Camera Kit',             5, 14, 1,   'available',         'Camera + Lens + Bag'),
(21, 'KIT-TRP-01', 'Tripod Stand',                5, 14, 1,   'available',         'Adjustable'),
(22, 'KIT-ARD-01', 'Arduino & Sensor Kit',        5, 15, 1,   'under_maintenance', 'Complete Starter Kit')
ON DUPLICATE KEY UPDATE
    resource_code    = VALUES(resource_code),
    resource_name    = VALUES(resource_name),
    resource_type_id = VALUES(resource_type_id),
    location_id      = VALUES(location_id),
    capacity         = VALUES(capacity),
    status           = VALUES(status),
    description      = VALUES(description);

-- ----------------------------------------------------------------------------
-- 5. Remove Unused Old Seed Rows & Reset Auto-Increment Counters
-- ----------------------------------------------------------------------------
DELETE FROM RESOURCE WHERE resource_id > 22;
DELETE FROM RESOURCE_TYPE WHERE resource_type_id > 5;
DELETE FROM LOCATION WHERE location_id > 15;

COMMIT;

SET FOREIGN_KEY_CHECKS = 1;
SET SQL_SAFE_UPDATES = 1;

ALTER TABLE RESOURCE AUTO_INCREMENT = 23;
ALTER TABLE RESOURCE_TYPE AUTO_INCREMENT = 6;
ALTER TABLE LOCATION AUTO_INCREMENT = 16;

-- ----------------------------------------------------------------------------
-- 6. Verification Output
-- ----------------------------------------------------------------------------
SELECT
    r.resource_id,
    r.resource_code,
    r.resource_name,
    rt.type_name AS category,
    CONCAT_WS(' · ',
        l.building_name,
        IF(l.floor_number IS NOT NULL, CONCAT('Floor ', l.floor_number), NULL),
        IF(l.room_number  IS NOT NULL, CONCAT('Room ',  l.room_number),  NULL)
    ) AS location,
    r.capacity,
    r.status,
    r.description
FROM RESOURCE r
JOIN RESOURCE_TYPE rt ON rt.resource_type_id = r.resource_type_id
LEFT JOIN LOCATION l ON l.location_id = r.location_id
ORDER BY r.resource_type_id, r.resource_id;
