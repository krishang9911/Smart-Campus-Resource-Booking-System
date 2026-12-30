-- ============================================================================
-- Smart Campus Resource & Lab Booking System
-- File: database/02_seed.sql (Aligned with Schema Version 2.0 & 22 Resources)
-- Resets user, booking, and related child tables cleanly while leaving ROLE
-- and RESOURCE reference data intact. Populates departments, locations,
-- 5 categories, and 22 resources. Users and bookings are intentionally left
-- empty for fresh signups using @campus.edu.in emails
-- (rollnumber@campus.edu.in, facultyid@campus.edu.in, adminid@campus.edu.in).
-- ============================================================================

USE smart_campus_db;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE AUDIT_LOG;
TRUNCATE TABLE CANCELLATION;
TRUNCATE TABLE USAGE_LOG;
TRUNCATE TABLE APPROVAL;
TRUNCATE TABLE MAINTENANCE;
TRUNCATE TABLE BOOKING_ITEM;
TRUNCATE TABLE BOOKING;
TRUNCATE TABLE `USER`;
SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. Seed DEPARTMENT (8 records)
-- ----------------------------------------------------------------------------
INSERT INTO DEPARTMENT (department_id, department_name, head_of_dept, contact_email, phone) VALUES
(1, 'Computer Science & Engineering', 'Dr. Arvind Swaminathan', 'cse.head@campus.edu', '+91-9876540101'),
(2, 'Electronics & Communication Engineering', 'Dr. Meenakshi Sundaram', 'ece.head@campus.edu', '+91-9876540102'),
(3, 'Mechanical Engineering', 'Dr. Harish Chandra', 'me.head@campus.edu', '+91-9876540103'),
(4, 'Electrical & Electronics Engineering', 'Dr. Suresh Namboodiri', 'eee.head@campus.edu', '+91-9876540104'),
(5, 'Civil & Environmental Engineering', 'Dr. Bhaskar Sen', 'civil.head@campus.edu', '+91-9876540105'),
(6, 'Biotechnology & Bio-Engineering', 'Dr. Radhika Menon', 'biotech.head@campus.edu', '+91-9876540106'),
(7, 'Physics & Nanotechnology', 'Dr. C. Subramanian', 'physics.head@campus.edu', '+91-9876540107'),
(8, 'Central Computing & Innovation Centre', 'Dr. A.P. Srivastava', 'ccic.head@campus.edu', '+91-9876540108');

-- ----------------------------------------------------------------------------
-- 2. USER (Intentionally left empty for fresh @campus.edu.in signups:
--    rollnumber@campus.edu.in, facultyid@campus.edu.in, adminid@campus.edu.in)
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 3. Seed LOCATION (15 records)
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
(15, 'IoT Lab',                   NULL, '302', 'Main Campus', 30);

-- ----------------------------------------------------------------------------
-- 4. Seed RESOURCE_TYPE (5 records)
-- ----------------------------------------------------------------------------
INSERT INTO RESOURCE_TYPE (resource_type_id, type_name, description) VALUES
(1, 'Labs',                   'University computer, AI, IoT, and robotics laboratories'),
(2, 'Rooms & Halls',          'Auditoriums, seminar halls, conference rooms, and study spaces'),
(3, 'Projectors & Displays',  'Portable projectors, smart boards, and projection screens'),
(4, 'Speakers & Mics',        'PA systems, Bluetooth speakers, and wireless microphones'),
(5, 'Hardware & Media Kits',  'DSLR camera kits, tripods, and Arduino electronics kits');

-- ----------------------------------------------------------------------------
-- 5. Seed RESOURCE (22 records)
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
(22, 'KIT-ARD-01', 'Arduino & Sensor Kit',        5, 15, 1,   'under_maintenance', 'Complete Starter Kit');

-- ----------------------------------------------------------------------------
-- 6. BOOKING, BOOKING_ITEM, APPROVAL, MAINTENANCE, AUDIT_LOG
--    Intentionally left empty for fresh signups using @campus.edu.in emails.
-- ----------------------------------------------------------------------------

-- ============================================================================
-- VERIFICATION QUERY: Record Count Across All 13 Tables
-- ============================================================================
SELECT 'ROLE' AS Table_Name, COUNT(*) AS Total_Records FROM ROLE
UNION ALL SELECT 'DEPARTMENT', COUNT(*) FROM DEPARTMENT
UNION ALL SELECT 'USER', COUNT(*) FROM `USER`
UNION ALL SELECT 'LOCATION', COUNT(*) FROM LOCATION
UNION ALL SELECT 'RESOURCE_TYPE', COUNT(*) FROM RESOURCE_TYPE
UNION ALL SELECT 'RESOURCE', COUNT(*) FROM RESOURCE
UNION ALL SELECT 'BOOKING', COUNT(*) FROM BOOKING
UNION ALL SELECT 'BOOKING_ITEM', COUNT(*) FROM BOOKING_ITEM
UNION ALL SELECT 'APPROVAL', COUNT(*) FROM APPROVAL
UNION ALL SELECT 'MAINTENANCE', COUNT(*) FROM MAINTENANCE
UNION ALL SELECT 'USAGE_LOG', COUNT(*) FROM USAGE_LOG
UNION ALL SELECT 'CANCELLATION', COUNT(*) FROM CANCELLATION
UNION ALL SELECT 'AUDIT_LOG', COUNT(*) FROM AUDIT_LOG;

USE smart_campus_db;
SELECT DISTINCT role_id FROM `USER`;