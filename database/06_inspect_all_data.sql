-- ============================================================================
-- Smart Campus Resource Booking System — LinkedIn Showcase & DB Inspection
-- Database : smart_campus_db
-- File     : database/06_inspect_all_data.sql
--
-- How to use in MySQL Workbench:
--   1. Run `USE smart_campus_db;` once at the top.
--   2. Highlight any single query below and press Ctrl+Enter to execute it.
--
-- Schema notes (verified against database/01_schema.sql, app/server.js, & live DB):
--   - `booking` does NOT have `resource_id`. Resources are linked via the
--     `booking_item` junction table: booking -> booking_item -> resource.
--   - `booking.status` ENUM values are lowercase:
--     'pending', 'confirmed' (approved), 'cancelled', 'completed', 'rejected'.
--   - Auto-approved bookings (faculty/admin) are tagged by app/server.js with
--     `approval.remarks = 'Auto-approved by role policy'`.
--   - Table names use lowercase to match the live MySQL server accurately.
-- ============================================================================

USE smart_campus_db;


-- ============================================================================
-- SECTION 1: OVERVIEW COUNTS
-- ============================================================================

-- 1A. Total users grouped by role
SELECT
    r.role_name,
    COUNT(u.user_id) AS total_users
FROM role AS r
LEFT JOIN `user` AS u ON u.role_id = r.role_id
GROUP BY r.role_id, r.role_name
ORDER BY r.role_id;

-- 1B. Total resources (should show 22 resources)
SELECT
    COUNT(*) AS total_resources,
    SUM(status = 'available')         AS available_count,
    SUM(status = 'occupied')          AS occupied_count,
    SUM(status = 'under_maintenance') AS maintenance_count,
    SUM(status = 'retired')           AS retired_count
FROM resource;

-- 1B (Optional detail). Resources grouped by category
SELECT
    rt.type_name AS category,
    COUNT(res.resource_id) AS resource_count
FROM resource_type AS rt
LEFT JOIN resource AS res ON res.resource_type_id = rt.resource_type_id
GROUP BY rt.resource_type_id, rt.type_name
ORDER BY rt.resource_type_id;

-- 1C. Bookings grouped by status (Pending, Approved, Rejected, Cancelled)
--     Note: Approved bookings are stored with status = 'confirmed' in MySQL.
SELECT 'Pending'   AS status_label, COUNT(*) AS total_bookings FROM booking WHERE status = 'pending'
UNION ALL
SELECT 'Approved'  AS status_label, COUNT(*) AS total_bookings FROM booking WHERE status = 'confirmed'
UNION ALL
SELECT 'Rejected'  AS status_label, COUNT(*) AS total_bookings FROM booking WHERE status = 'rejected'
UNION ALL
SELECT 'Cancelled' AS status_label, COUNT(*) AS total_bookings FROM booking WHERE status = 'cancelled';

-- 1C (Optional detail). Bookings by requester role and status
SELECT
    r.role_name AS requester_role,
    CASE b.status
        WHEN 'confirmed' THEN 'Approved'
        WHEN 'pending'   THEN 'Pending'
        WHEN 'rejected'  THEN 'Rejected'
        WHEN 'cancelled' THEN 'Cancelled'
        ELSE b.status
    END AS status_label,
    COUNT(*) AS total_bookings
FROM booking AS b
JOIN `user` AS u ON u.user_id = b.user_id
JOIN role AS r   ON r.role_id = u.role_id
GROUP BY r.role_name, b.status
ORDER BY r.role_name, b.status;


-- ============================================================================
-- SECTION 2: ALL BOOKINGS (newest first)
-- ============================================================================
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    u.email,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    CASE b.status
        WHEN 'confirmed' THEN 'Approved'
        WHEN 'pending'   THEN 'Pending'
        WHEN 'rejected'  THEN 'Rejected'
        WHEN 'cancelled' THEN 'Cancelled'
        ELSE b.status
    END AS status,
    b.purpose,
    COALESCE(b.rejection_reason, CASE WHEN ap.decision = 'rejected' THEN ap.remarks END) AS rejection_reason,
    CASE
        WHEN b.status = 'confirmed' AND ap.remarks = 'Auto-approved by role policy' THEN 'Auto-Approved'
        WHEN b.status = 'confirmed' THEN 'Manually Approved'
        ELSE NULL
    END AS approval_type
FROM booking AS b
JOIN `user` AS u          ON u.user_id = b.user_id
JOIN role AS r            ON r.role_id = u.role_id
LEFT JOIN booking_item AS bi ON bi.booking_id = b.booking_id
LEFT JOIN resource AS res    ON res.resource_id = bi.resource_id
LEFT JOIN approval AS ap     ON ap.booking_id = b.booking_id
ORDER BY b.booking_id DESC;


-- ============================================================================
-- SECTION 3: PENDING BOOKINGS
-- ============================================================================
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    u.email,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.status,
    b.purpose
FROM booking AS b
JOIN `user` AS u             ON u.user_id = b.user_id
JOIN role AS r               ON r.role_id = u.role_id
LEFT JOIN booking_item AS bi ON bi.booking_id = b.booking_id
LEFT JOIN resource AS res    ON res.resource_id = bi.resource_id
WHERE b.status = 'pending'
ORDER BY b.start_time ASC, b.booking_id DESC;


-- ============================================================================
-- SECTION 4: APPROVED BOOKINGS (clearly showing Auto-Approved vs Manual)
-- Includes both currently active approved bookings ('confirmed' / 'completed')
-- AND any booking that received an 'approved' decision in the approval table
-- (even if it was later cancelled), with its current status clearly labeled.
-- ============================================================================
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    u.email,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    CASE b.status
        WHEN 'confirmed' THEN 'Approved'
        WHEN 'completed' THEN 'Completed'
        WHEN 'cancelled' THEN 'Approved (Later Cancelled)'
        ELSE b.status
    END AS status,
    CASE
        WHEN ap.remarks = 'Auto-approved by role policy' THEN 'Auto-Approved'
        ELSE 'Manually Approved'
    END AS approval_type,
    CONCAT(du.first_name, ' ', du.last_name) AS approved_by,
    dr.role_name AS approver_role,
    ap.remarks AS approval_remarks,
    ap.decided_at,
    b.purpose
FROM booking AS b
JOIN `user` AS u             ON u.user_id = b.user_id
JOIN role AS r               ON r.role_id = u.role_id
LEFT JOIN booking_item AS bi ON bi.booking_id = b.booking_id
LEFT JOIN resource AS res    ON res.resource_id = bi.resource_id
LEFT JOIN approval AS ap     ON ap.booking_id = b.booking_id AND ap.decision = 'approved'
LEFT JOIN `user` AS du       ON du.user_id = ap.approver_id
LEFT JOIN role AS dr         ON dr.role_id = du.role_id
WHERE b.status IN ('confirmed', 'completed')
   OR ap.decision = 'approved'
ORDER BY b.booking_id DESC;


-- ============================================================================
-- SECTION 5: REJECTED BOOKINGS (including rejection_reason)
-- ============================================================================
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    u.email,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.status,
    COALESCE(b.rejection_reason, ap.remarks) AS rejection_reason,
    CONCAT(du.first_name, ' ', du.last_name) AS rejected_by,
    dr.role_name AS reviewer_role,
    ap.decided_at,
    b.purpose
FROM booking AS b
JOIN `user` AS u             ON u.user_id = b.user_id
JOIN role AS r               ON r.role_id = u.role_id
LEFT JOIN booking_item AS bi ON bi.booking_id = b.booking_id
LEFT JOIN resource AS res    ON res.resource_id = bi.resource_id
LEFT JOIN approval AS ap     ON ap.booking_id = b.booking_id AND ap.decision = 'rejected'
LEFT JOIN `user` AS du       ON du.user_id = ap.approver_id
LEFT JOIN role AS dr         ON dr.role_id = du.role_id
WHERE b.status = 'rejected'
ORDER BY b.booking_id DESC;


-- ============================================================================
-- SECTION 6: CANCELLED BOOKINGS
-- ============================================================================
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    u.email,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.status,
    b.purpose,
    CONCAT(cu.first_name, ' ', cu.last_name) AS cancelled_by,
    cr.role_name AS cancelled_by_role,
    cn.reason AS cancellation_reason,
    cn.cancelled_at
FROM booking AS b
JOIN `user` AS u             ON u.user_id = b.user_id
JOIN role AS r               ON r.role_id = u.role_id
LEFT JOIN booking_item AS bi ON bi.booking_id = b.booking_id
LEFT JOIN resource AS res    ON res.resource_id = bi.resource_id
LEFT JOIN cancellation AS cn ON cn.booking_id = b.booking_id
LEFT JOIN `user` AS cu       ON cu.user_id = cn.cancelled_by
LEFT JOIN role AS cr         ON cr.role_id = cu.role_id
WHERE b.status = 'cancelled'
ORDER BY b.booking_id DESC;


-- ============================================================================
-- SECTION 7: RESET TEST BOOKINGS (COMMENTED OUT BY DEFAULT)
-- Safely wipes ONLY booking-related tables so you can re-record cleanly.
-- Does NOT touch: role, user, department, location, resource_type, resource, maintenance.
-- Highlight the lines below, uncomment them in Workbench (Ctrl+/), and run.
-- ============================================================================
-- USE smart_campus_db;
-- SET SQL_SAFE_UPDATES = 0;
-- START TRANSACTION;
--
-- DELETE FROM audit_log;
-- DELETE FROM usage_log;
-- DELETE FROM cancellation;
-- DELETE FROM approval;
-- DELETE FROM booking_item;
-- DELETE FROM booking;
--
-- COMMIT;
-- SET SQL_SAFE_UPDATES = 1;
--
-- -- Reset AUTO_INCREMENT counters for a fresh demo recording
-- ALTER TABLE audit_log    AUTO_INCREMENT = 1;
-- ALTER TABLE usage_log    AUTO_INCREMENT = 1;
-- ALTER TABLE cancellation AUTO_INCREMENT = 1;
-- ALTER TABLE approval     AUTO_INCREMENT = 1;
-- ALTER TABLE booking_item AUTO_INCREMENT = 1;
-- ALTER TABLE booking      AUTO_INCREMENT = 1;
