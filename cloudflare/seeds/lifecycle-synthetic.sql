-- Synthetic lifecycle seed. Local and test only.
-- Not real Kissmet rooms, rates, capacities, or people.
-- Staff password is Synthetic-Phase6-Staff-01. Do not apply remotely.
PRAGMA foreign_keys = ON;
INSERT INTO roles (id, code, name, is_system) VALUES
  (1, 'super_admin', 'Super Admin', 1),
  (2, 'manager', 'Manager', 1),
  (3, 'reception', 'Reception', 1),
  (4, 'accounts', 'Accounts', 1),
  (5, 'maintenance', 'Maintenance', 1);
INSERT INTO institutions (id, code, name, status) VALUES (1, 'synu', 'Synthetic University', 'active');
INSERT INTO academic_sessions (id, code, name, starts_on, ends_on, status) VALUES (1, 'SYN-26', 'Synthetic 2026/27', '2026-09-01', '2027-08-31', 'active');
INSERT INTO lease_periods (id, kind, code, name, starts_on, ends_on, status, academic_session_id) VALUES (1, 'academic_calendar', 'SYN-AC', 'Synthetic academic year', '2026-09-01', '2027-08-31', 'active', 1);
INSERT INTO room_types (id, code, name, description, status) VALUES (1, 'SYN-SHARED', 'Synthetic shared room', 'Fixture only. Not a Kissmet room type or price.', 'active');
INSERT INTO rooms (id, room_code, room_name, floor, capacity, gender_policy, status) VALUES
  (1, 'SYN-F', 'Synthetic female', '1', 2, 'female', 'available'),
  (2, 'SYN-M', 'Synthetic male', '1', 2, 'male', 'available'),
  (3, 'SYN-X', 'Synthetic mixed', '2', 4, 'any', 'available');
INSERT INTO beds (id, room_id, bed_code, label, status) VALUES
  (1, 1, 'SYN-F-A', 'A', 'available'),
  (2, 1, 'SYN-F-B', 'B', 'available'),
  (3, 2, 'SYN-M-A', 'A', 'available'),
  (4, 3, 'SYN-X-A', 'A', 'available'),
  (5, 3, 'SYN-X-B', 'B', 'available'),
  (6, 3, 'SYN-X-C', 'C', 'available');
INSERT INTO rate_cards (id, lease_period_id, occupancy_capacity, rate_code, amount_minor, currency, status) VALUES (1, 1, 2, 'SYN-AC-2', 200000, 'GHS', 'active');
INSERT INTO users (id, email, phone, username, display_name, user_type, status, password_hash, must_change_password) VALUES
  (1, 'syn.super@example.test', '233555018001', 'syn.super', 'Synthetic Super', 'staff', 'active', 'pbkdf2-sha256$100000$d35dd503f046ab49fe0c418c044df4cb$6f9791c7a1d3c2e9df4ceb73a1c382e312c0b3e06eccdd307930d2ea2882828b', 0),
  (2, 'syn.manager@example.test', '233555018002', 'syn.manager', 'Synthetic Manager', 'staff', 'active', 'pbkdf2-sha256$100000$d35dd503f046ab49fe0c418c044df4cb$6f9791c7a1d3c2e9df4ceb73a1c382e312c0b3e06eccdd307930d2ea2882828b', 0),
  (3, 'syn.reception@example.test', '233555018003', 'syn.reception', 'Synthetic Reception', 'staff', 'active', 'pbkdf2-sha256$100000$d35dd503f046ab49fe0c418c044df4cb$6f9791c7a1d3c2e9df4ceb73a1c382e312c0b3e06eccdd307930d2ea2882828b', 0),
  (4, 'syn.accounts@example.test', '233555018004', 'syn.accounts', 'Synthetic Accounts', 'staff', 'active', 'pbkdf2-sha256$100000$d35dd503f046ab49fe0c418c044df4cb$6f9791c7a1d3c2e9df4ceb73a1c382e312c0b3e06eccdd307930d2ea2882828b', 0),
  (5, 'syn.maintenance@example.test', '233555018005', 'syn.maintenance', 'Synthetic Maintenance', 'staff', 'active', 'pbkdf2-sha256$100000$d35dd503f046ab49fe0c418c044df4cb$6f9791c7a1d3c2e9df4ceb73a1c382e312c0b3e06eccdd307930d2ea2882828b', 0);
INSERT INTO users (id, email, phone, display_name, user_type, status) VALUES
  (101, 'syn.registrant@example.test', '233555019101', 'Synthetic registrant', 'resident', 'active'),
  (102, 'syn.draft@example.test', '233555019102', 'Synthetic draft', 'resident', 'active'),
  (103, 'syn.submitted@example.test', '233555019103', 'Synthetic submitted', 'resident', 'active'),
  (104, 'syn.under_review@example.test', '233555019104', 'Synthetic under_review', 'resident', 'active'),
  (105, 'syn.corrections_required@example.test', '233555019105', 'Synthetic corrections_required', 'resident', 'active'),
  (106, 'syn.rejected@example.test', '233555019106', 'Synthetic rejected', 'resident', 'active'),
  (107, 'syn.cancelled@example.test', '233555019107', 'Synthetic cancelled', 'resident', 'active'),
  (108, 'syn.withdrawn@example.test', '233555019108', 'Synthetic withdrawn', 'resident', 'active'),
  (109, 'syn.reapplicant@example.test', '233555019109', 'Synthetic reapplicant', 'resident', 'active'),
  (110, 'syn.approved_applicant@example.test', '233555019110', 'Synthetic approved_applicant', 'resident', 'active'),
  (111, 'syn.future_allocation@example.test', '233555019111', 'Synthetic future_allocation', 'resident', 'active'),
  (112, 'syn.current_resident@example.test', '233555019112', 'Synthetic current_resident', 'resident', 'active'),
  (113, 'syn.expired_allocation@example.test', '233555019113', 'Synthetic expired_allocation', 'resident', 'active'),
  (114, 'syn.past_resident@example.test', '233555019114', 'Synthetic past_resident', 'resident', 'active');
INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES
  (1, 1, 1, 'SYN-STF-9001', 'active'),
  (2, 2, 2, 'SYN-STF-9002', 'active'),
  (3, 3, 3, 'SYN-STF-9003', 'active'),
  (4, 4, 4, 'SYN-STF-9004', 'active'),
  (5, 5, 5, 'SYN-STF-9005', 'active');
INSERT INTO residents (id, user_id, institution_id, resident_code, student_id, first_name, last_name, gender, status, resident_kind, phone_verified_at) VALUES
  (101, 101, 1, 'KSM-RES-0101', 'SYN-9101', 'Synthetic', 'registrant', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (102, 102, 1, 'KSM-RES-0102', 'SYN-9102', 'Synthetic', 'draft', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (103, 103, 1, 'KSM-RES-0103', 'SYN-9103', 'Synthetic', 'submitted', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (104, 104, 1, 'KSM-RES-0104', 'SYN-9104', 'Synthetic', 'under review', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (105, 105, 1, 'KSM-RES-0105', 'SYN-9105', 'Synthetic', 'corrections required', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (106, 106, 1, 'KSM-RES-0106', 'SYN-9106', 'Synthetic', 'rejected', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (107, 107, 1, 'KSM-RES-0107', 'SYN-9107', 'Synthetic', 'cancelled', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (108, 108, 1, 'KSM-RES-0108', 'SYN-9108', 'Synthetic', 'withdrawn', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (109, 109, 1, 'KSM-RES-0109', 'SYN-9109', 'Synthetic', 'reapplicant', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (110, 110, 1, 'KSM-RES-0110', 'SYN-9110', 'Synthetic', 'approved applicant', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (111, 111, 1, 'KSM-RES-0111', 'SYN-9111', 'Synthetic', 'future allocation', 'female', 'applicant', 'student', '2026-11-01T00:00:00.000Z'),
  (112, 112, 1, 'KSM-RES-0112', 'SYN-9112', 'Synthetic', 'current resident', 'female', 'resident', 'student', '2026-11-01T00:00:00.000Z'),
  (113, 113, 1, 'KSM-RES-0113', 'SYN-9113', 'Synthetic', 'expired allocation', 'female', 'resident', 'student', '2026-11-01T00:00:00.000Z'),
  (114, 114, 1, 'KSM-RES-0114', 'SYN-9114', 'Synthetic', 'past resident', 'male', 'past_resident', 'student', '2026-11-01T00:00:00.000Z');
INSERT INTO applications (id, resident_id, academic_session_id, lease_period_id, lease_kind, preferred_room_type_id, application_number, status, submitted_at, decision_notes, correction_request, status_actor, status_reason) VALUES
  (1021, 102, 1, 1, 'academic_calendar', 1, 'KSM-APP-1021', 'draft', NULL, NULL, NULL, NULL, NULL),
  (1031, 103, 1, 1, 'academic_calendar', 1, 'KSM-APP-1031', 'submitted', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL),
  (1041, 104, 1, 1, 'academic_calendar', 1, 'KSM-APP-1041', 'under_review', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL),
  (1051, 105, 1, 1, 'academic_calendar', 1, 'KSM-APP-1051', 'corrections_required', '2026-11-15T00:00:00.000Z', 'Upload a clearer student card.', 'Upload a clearer student card.', 'staff', 'Upload a clearer student card.'),
  (1061, 106, 1, 1, 'academic_calendar', 1, 'KSM-APP-1061', 'rejected', '2026-11-15T00:00:00.000Z', 'Synthetic rejection reason.', NULL, 'staff', 'Synthetic rejection reason.'),
  (1071, 107, 1, 1, 'academic_calendar', 1, 'KSM-APP-1071', 'cancelled', '2026-11-15T00:00:00.000Z', 'Synthetic cancellation reason.', NULL, 'staff', 'Synthetic cancellation reason.'),
  (1081, 108, 1, 1, 'academic_calendar', 1, 'KSM-APP-1081', 'withdrawn', '2026-11-15T00:00:00.000Z', NULL, NULL, 'resident', 'Synthetic withdrawal reason.'),
  (1091, 109, 1, 1, 'academic_calendar', 1, 'KSM-APP-1091', 'withdrawn', '2026-11-15T00:00:00.000Z', NULL, NULL, 'resident', 'Plans changed for this period.'),
  (1092, 109, 1, 1, 'academic_calendar', 1, 'KSM-APP-1092', 'draft', NULL, NULL, NULL, NULL, NULL),
  (1101, 110, 1, 1, 'academic_calendar', 1, 'KSM-APP-1101', 'approved', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL),
  (1111, 111, 1, 1, 'academic_calendar', 1, 'KSM-APP-1111', 'approved', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL),
  (1121, 112, 1, 1, 'academic_calendar', 1, 'KSM-APP-1121', 'approved', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL),
  (1131, 113, 1, 1, 'academic_calendar', 1, 'KSM-APP-1131', 'approved', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL),
  (1141, 114, 1, 1, 'academic_calendar', 1, 'KSM-APP-1141', 'approved', '2026-11-15T00:00:00.000Z', NULL, NULL, NULL, NULL);
INSERT INTO bookings (id, resident_id, academic_session_id, application_id, booking_number, status, total_amount_minor, currency, priced_room_id, lease_period_id, lease_kind, starts_on, ends_on, maintenance_fee_minor) VALUES
  (1, 110, 1, (SELECT id FROM applications WHERE resident_id = 110 AND status = 'approved'), 'KSM-BKG-9001', 'pending', 200000, 'GHS', 1, 1, 'academic_calendar', NULL, NULL, 20000),
  (2, 111, 1, (SELECT id FROM applications WHERE resident_id = 111 AND status = 'approved'), 'KSM-BKG-9002', 'confirmed', 200000, 'GHS', 3, 1, 'academic_calendar', '2099-06-01', '2099-12-31', 20000),
  (3, 112, 1, (SELECT id FROM applications WHERE resident_id = 112 AND status = 'approved'), 'KSM-BKG-9003', 'confirmed', 200000, 'GHS', 1, 1, 'academic_calendar', '2026-12-01', '2027-08-31', 20000),
  (4, 113, 1, (SELECT id FROM applications WHERE resident_id = 113 AND status = 'approved'), 'KSM-BKG-9004', 'confirmed', 200000, 'GHS', 3, 1, 'academic_calendar', '2026-01-01', '2026-06-30', 20000),
  (5, 114, 1, (SELECT id FROM applications WHERE resident_id = 114 AND status = 'approved'), 'KSM-BKG-9005', 'completed', 200000, 'GHS', 3, 1, 'academic_calendar', '2026-01-01', '2026-06-30', 20000);
INSERT INTO payments (id, booking_id, resident_id, payment_reference, status, amount_minor, currency, method, verified_at) VALUES
  (1, 3, 112, 'KSM-PAY-9001', 'verified', 220000, 'GHS', 'cash', '2026-11-02T00:00:00.000Z'),
  (2, 5, 114, 'KSM-PAY-9002', 'verified', 220000, 'GHS', 'cash', '2026-02-01T00:00:00.000Z');
INSERT INTO receipts (payment_id, receipt_number, status, issued_at) VALUES
  (1, 'KSM-RCP-9001', 'issued', '2026-11-02T00:00:00.000Z'),
  (2, 'KSM-RCP-9002', 'issued', '2026-02-01T00:00:00.000Z');
INSERT INTO allocations (id, booking_id, resident_id, academic_session_id, bed_id, status, starts_on, ends_on) VALUES
  (1, 2, 111, 1, 6, 'active', '2099-06-01', '2099-12-31'),
  (2, 3, 112, 1, 1, 'active', '2026-12-01', '2027-08-31'),
  (3, 5, 114, 1, 4, 'ended', '2026-01-01', '2026-06-30'),
  (4, 4, 113, 1, 5, 'active', '2026-01-01', '2026-06-30');
INSERT INTO announcements (id, title, body, audience, severity, status, published_at) VALUES
  (1, 'Synthetic applicant notice', 'For applicants only.', 'applicants', 'normal', 'published', '2026-11-01T00:00:00.000Z'),
  (2, 'Synthetic approved notice', 'For approved applicants only.', 'approved_applicants', 'normal', 'published', '2026-11-01T00:00:00.000Z'),
  (3, 'Synthetic resident notice', 'For current residents only.', 'residents', 'normal', 'published', '2026-11-01T00:00:00.000Z'),
  (4, 'Synthetic everyone notice', 'For every signed-in resident.', 'all', 'normal', 'published', '2026-11-01T00:00:00.000Z');
INSERT INTO announcement_channels (announcement_id, channel, status) VALUES
  (1, 'resident_portal', 'enabled'),
  (2, 'resident_portal', 'enabled'),
  (3, 'resident_portal', 'enabled'),
  (4, 'resident_portal', 'enabled');
INSERT INTO accommodation_enquiries (id, enquiry_number, contact_name, email, preferred_term, message, status) VALUES
  (1, 'KSM-ENQ-9001', 'Synthetic Enquirer', 'enquirer@example.test', 'academic_calendar', 'Synthetic question about a future stay.', 'new');
INSERT INTO sessions (user_id, session_token_hash, status, expires_at) VALUES
  (1, 'cfb181637fb05a62fc30c99f1de53108cd0f261a14e6a1e8f2806895a1af6ebc', 'active', '2099-01-01T00:00:00.000Z'),
  (2, '1a82f2e38ba655a0f53502d0b41ee1c301e9636ffafe24d680d6dda4e9e38d99', 'active', '2099-01-01T00:00:00.000Z'),
  (3, '10e61996b457ad5b965618ab70fbb8b285696a3585aec36935f87a8823886f66', 'active', '2099-01-01T00:00:00.000Z'),
  (4, '8c914601b5ba8b807e746ad2657bfde1d9479c00701afc6567d52697dff815f1', 'active', '2099-01-01T00:00:00.000Z'),
  (5, '06d86cea5348ff20f6b71c71a5d3b9c2618fc7b6671bab6ff8cf80fd9d9d2c4b', 'active', '2099-01-01T00:00:00.000Z'),
  (101, '660727b8a3b7e9c4c54d9b17784b7f29cae0dae37c17aca7007606cd6fc65939', 'active', '2099-01-01T00:00:00.000Z'),
  (102, 'ced4dde2e3a9ae058153c06732602e37a2b1fb38437352b3843ff4d6b971f2a9', 'active', '2099-01-01T00:00:00.000Z'),
  (103, 'be17b9dac78c25dd822015a9ccce5a62e935a89271694cf1a1b3fb2d5901a7dc', 'active', '2099-01-01T00:00:00.000Z'),
  (104, 'b991a7d6ccca4ab9d8f815ef8e2a129cd8e32d4555fb1aa2e5bdf2b4452d0bdb', 'active', '2099-01-01T00:00:00.000Z'),
  (105, '22cf4140d0f728a90250453a06bbc762d7aa455d7af4ed4bb048f73954f78b61', 'active', '2099-01-01T00:00:00.000Z'),
  (106, '9b3203e3d6fee6e747f4105b4076b2b0b10acfbb4e82b0f8d8cf2970821cf38e', 'active', '2099-01-01T00:00:00.000Z'),
  (107, 'f3103a555a471ce51a8ea2d5228f8d3b916163806c41c3d2480938b46999b990', 'active', '2099-01-01T00:00:00.000Z'),
  (108, 'e3e28fab71929840b1f0b1f85d1917d04d807f9811d4afc2144bba984c76f022', 'active', '2099-01-01T00:00:00.000Z'),
  (109, 'bed497a7708b531a7c48d9da982559939d59329451dc44a3be8fc84accb0bcd5', 'active', '2099-01-01T00:00:00.000Z'),
  (110, '7c0672b0e2df1f4efeeb4417c136faee2245902dfd6debdaae2cd3a23963701d', 'active', '2099-01-01T00:00:00.000Z'),
  (111, 'efd3718f20356e47951b952606ddadadb22be08cb439ff48a42880a4026e2105', 'active', '2099-01-01T00:00:00.000Z'),
  (112, 'c5d34b468bdc17d90f1a5764cf41077ae8a4dccf0a9aa55b13816542b25f8c04', 'active', '2099-01-01T00:00:00.000Z'),
  (113, '37bbe14f428e9825b8a784a89e654fbddb296f56a173fe8cd88dc2dc2b65163a', 'active', '2099-01-01T00:00:00.000Z'),
  (114, '3ac5d79e0c4a422d1b237963a8d06d4e1d9bca2dba2c19d9e3049d7ba55798c1', 'active', '2099-01-01T00:00:00.000Z');
UPDATE resident_code_sequence SET next_value = 200 WHERE id = 1;
UPDATE application_number_sequence SET next_value = 200 WHERE id = 1;
UPDATE booking_number_sequence SET next_value = 200 WHERE id = 1;
UPDATE payment_reference_sequence SET next_value = 200 WHERE id = 1;
UPDATE maintenance_request_sequence SET next_value = 200 WHERE id = 1;
UPDATE refund_number_sequence SET next_value = 200 WHERE id = 1;
UPDATE receipt_number_sequence SET next_value = 200 WHERE id = 1;
