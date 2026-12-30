USE smart_campus_db;

-- ============================================================================
-- 1. OVERVIEW: All tables & row counts
-- ============================================================================
SHOW TABLES;

SELECT
    table_name,
    table_rows AS estimated_rows
FROM information_schema.tables
WHERE table_schema = 'smart_campus_db'
ORDER BY table_name;

-- Exact row counts for each core table
SELECT 'ROLE' AS table_name, COUNT(*) AS exact_rows FROM ROLE
UNION ALL
SELECT 'USER', COUNT(*) FROM USER
UNION ALL
SELECT 'RESOURCE', COUNT(*) FROM RESOURCE
UNION ALL
SELECT 'BOOKING', COUNT(*) FROM BOOKING;


-- ============================================================================
-- 2. ALL RECORDS PER TABLE
-- ============================================================================
SELECT * FROM ROLE ORDER BY role_id;
SELECT * FROM USER ORDER BY user_id;
SELECT * FROM RESOURCE ORDER BY resource_id;
SELECT * FROM BOOKING ORDER BY booking_id DESC;


-- ============================================================================
-- 3. BOOKING SUMMARY (by status & by role)
-- ============================================================================
SELECT status, COUNT(*) AS total
FROM BOOKING
GROUP BY status
ORDER BY status;

SELECT
    r.role_name,
    b.status,
    COUNT(*) AS total
FROM BOOKING b
JOIN USER u ON b.user_id = u.user_id
JOIN ROLE r ON u.role_id = r.role_id
GROUP BY r.role_name, b.status
ORDER BY r.role_name, b.status;


-- ============================================================================
-- 4. BOOKINGS BY STATUS (readable view with resource, user, and role)
-- ============================================================================

-- 4A. ALL bookings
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
    b.rejection_reason
FROM BOOKING b
JOIN USER u ON b.user_id = u.user_id
JOIN ROLE r ON u.role_id = r.role_id
JOIN RESOURCE res ON b.resource_id = res.resource_id
ORDER BY b.booking_id DESC;

-- 4B. PENDING bookings
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.purpose
FROM BOOKING b
JOIN USER u ON b.user_id = u.user_id
JOIN ROLE r ON u.role_id = r.role_id
JOIN RESOURCE res ON b.resource_id = res.resource_id
WHERE b.status = 'pending'
ORDER BY b.start_time ASC;

-- 4C. APPROVED bookings
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.purpose
FROM BOOKING b
JOIN USER u ON b.user_id = u.user_id
JOIN ROLE r ON u.role_id = r.role_id
JOIN RESOURCE res ON b.resource_id = res.resource_id
WHERE b.status = 'approved'
ORDER BY b.start_time ASC;

-- 4D. REJECTED bookings
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.rejection_reason
FROM BOOKING b
JOIN USER u ON b.user_id = u.user_id
JOIN ROLE r ON u.role_id = r.role_id
JOIN RESOURCE res ON b.resource_id = res.resource_id
WHERE b.status = 'rejected'
ORDER BY b.booking_id DESC;

-- 4E. CANCELLED bookings
SELECT
    b.booking_id,
    res.resource_code,
    res.resource_name,
    CONCAT(u.first_name, ' ', u.last_name) AS requested_by,
    r.role_name AS requester_role,
    b.start_time,
    b.end_time,
    b.purpose
FROM BOOKING b
JOIN USER u ON b.user_id = u.user_id
JOIN ROLE r ON u.role_id = r.role_id
JOIN RESOURCE res ON b.resource_id = res.resource_id
WHERE b.status = 'cancelled'
ORDER BY b.booking_id DESC;