/**
 * Synthetic lifecycle seed for local integration only.
 *
 * Invented names, rooms, and amounts. Not Kissmet inventory, tariffs, or staff.
 * Refuses remote, staging, and production apply. The default writes SQL and does not
 * touch a database. --check applies it to an in-memory sql.js database after migrations
 * 0001–0028. Never pass this file to `wrangler d1 execute --remote`.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
export const SYNTHETIC_STAFF_PASSWORD = "Synthetic-Phase6-Staff-01";
export const SEED_SQL_PATH = path.join(root, "seeds/lifecycle-synthetic.sql");
export const SEED_ACCOUNTS_PATH = path.join(root, "seeds/lifecycle-synthetic.accounts.json");

const STAFF = [
  ["super_admin", "syn.super", "Synthetic Super", "SYN-STF-9001", "syn-p6-super-0123456789abcdef"],
  ["manager", "syn.manager", "Synthetic Manager", "SYN-STF-9002", "syn-p6-manager-0123456789abcdef"],
  ["reception", "syn.reception", "Synthetic Reception", "SYN-STF-9003", "syn-p6-reception-0123456789abcdef"],
  ["accounts", "syn.accounts", "Synthetic Accounts", "SYN-STF-9004", "syn-p6-accounts-0123456789abcdef"],
  ["maintenance", "syn.maintenance", "Synthetic Maintenance", "SYN-STF-9005", "syn-p6-maintenance-0123456789abcdef"]
];

const PEOPLE = [
  ["registrant", "applicant", null],
  ["draft", "applicant", "draft"],
  ["submitted", "applicant", "submitted"],
  ["under_review", "applicant", "under_review"],
  ["corrections_required", "applicant", "corrections_required"],
  ["rejected", "applicant", "rejected"],
  ["cancelled", "applicant", "cancelled"],
  ["withdrawn", "applicant", "withdrawn"],
  ["reapplicant", "applicant", "reapplicant"],
  ["approved_applicant", "applicant", "approved"],
  ["future_allocation", "applicant", "approved"],
  ["current_resident", "resident", "approved"],
  ["expired_allocation", "resident", "approved"],
  ["past_resident", "past_resident", "approved"]
];

function quote(value) {
  if (value == null) return "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

async function pbkdf2(password) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = [...saltBytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256);
  const digest = [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `pbkdf2-sha256$100000$${salt}$${digest}`;
}

async function sha256(value) {
  const bits = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildLifecycleSeed() {
  const today = new Date().toISOString().slice(0, 10);
  const passwordHash = await pbkdf2(SYNTHETIC_STAFF_PASSWORD);
  const staff = [];
  for (let i = 0; i < STAFF.length; i += 1) {
    const [role, username, displayName, staffCode, token] = STAFF[i];
    staff.push({
      id: i + 1,
      role,
      username,
      displayName,
      staffCode,
      email: `${username}@example.test`,
      phone: `23355501800${i + 1}`,
      token,
      tokenHash: await sha256(token),
      password: SYNTHETIC_STAFF_PASSWORD
    });
  }
  const people = [];
  for (let i = 0; i < PEOPLE.length; i += 1) {
    const [key, status, application] = PEOPLE[i];
    const id = 101 + i;
    const token = `syn-p6-${key}-0123456789abcdef`;
    people.push({
      id,
      key,
      status,
      application,
      firstName: "Synthetic",
      lastName: key.replaceAll("_", " "),
      studentId: `SYN-${9000 + id}`,
      phone: `233555019${id}`,
      email: `syn.${key}@example.test`,
      gender: key === "past_resident" ? "male" : "female",
      token,
      tokenHash: await sha256(token)
    });
  }

  const lines = [
    "-- Synthetic lifecycle seed. Local and test only.",
    "-- Not real Kissmet rooms, rates, capacities, or people.",
    "-- Staff password is Synthetic-Phase6-Staff-01. Do not apply remotely.",
    "PRAGMA foreign_keys = ON;",
    "INSERT INTO roles (id, code, name, is_system) VALUES",
    "  (1, 'super_admin', 'Super Admin', 1),",
    "  (2, 'manager', 'Manager', 1),",
    "  (3, 'reception', 'Reception', 1),",
    "  (4, 'accounts', 'Accounts', 1),",
    "  (5, 'maintenance', 'Maintenance', 1);",
    "INSERT INTO institutions (id, code, name, status) VALUES (1, 'synu', 'Synthetic University', 'active');",
    "INSERT INTO academic_sessions (id, code, name, starts_on, ends_on, status) VALUES (1, 'SYN-26', 'Synthetic 2026/27', '2026-09-01', '2027-08-31', 'active');",
    "INSERT INTO lease_periods (id, kind, code, name, starts_on, ends_on, status, academic_session_id) VALUES (1, 'academic_calendar', 'SYN-AC', 'Synthetic academic year', '2026-09-01', '2027-08-31', 'active', 1);",
    "INSERT INTO room_types (id, code, name, description, status) VALUES (1, 'SYN-SHARED', 'Synthetic shared room', 'Fixture only. Not a Kissmet room type or price.', 'active');",
    "INSERT INTO rooms (id, room_code, room_name, floor, capacity, gender_policy, status) VALUES",
    "  (1, 'SYN-F', 'Synthetic female', '1', 2, 'female', 'available'),",
    "  (2, 'SYN-M', 'Synthetic male', '1', 2, 'male', 'available'),",
    "  (3, 'SYN-X', 'Synthetic mixed', '2', 4, 'any', 'available');",
    "INSERT INTO beds (id, room_id, bed_code, label, status) VALUES",
    "  (1, 1, 'SYN-F-A', 'A', 'available'),",
    "  (2, 1, 'SYN-F-B', 'B', 'available'),",
    "  (3, 2, 'SYN-M-A', 'A', 'available'),",
    "  (4, 3, 'SYN-X-A', 'A', 'available'),",
    "  (5, 3, 'SYN-X-B', 'B', 'available'),",
    "  (6, 3, 'SYN-X-C', 'C', 'available');",
    "INSERT INTO rate_cards (id, lease_period_id, occupancy_capacity, rate_code, amount_minor, currency, status) VALUES (1, 1, 2, 'SYN-AC-2', 200000, 'GHS', 'active');"
  ];

  const userRows = staff.map((row) => `(${row.id}, ${quote(row.email)}, ${quote(row.phone)}, ${quote(row.username)}, ${quote(row.displayName)}, 'staff', 'active', ${quote(passwordHash)}, 0)`);
  const residentUserRows = people.map((row) => `(${row.id}, ${quote(row.email)}, ${quote(row.phone)}, ${quote(`Synthetic ${row.key}`)}, 'resident', 'active')`);
  lines.push(`INSERT INTO users (id, email, phone, username, display_name, user_type, status, password_hash, must_change_password) VALUES\n  ${userRows.join(",\n  ")};`);
  lines.push(`INSERT INTO users (id, email, phone, display_name, user_type, status) VALUES\n  ${residentUserRows.join(",\n  ")};`);
  lines.push(`INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES\n  ${staff.map((row) => `(${row.id}, ${row.id}, ${row.id}, ${quote(row.staffCode)}, 'active')`).join(",\n  ")};`);
  lines.push(`INSERT INTO residents (id, user_id, institution_id, resident_code, student_id, first_name, last_name, gender, status, resident_kind, phone_verified_at) VALUES\n  ${people.map((row) => `(${row.id}, ${row.id}, 1, ${quote(`KSM-RES-${String(row.id).padStart(4, "0")}`)}, ${quote(row.studentId)}, 'Synthetic', ${quote(row.lastName)}, ${quote(row.gender)}, ${quote(row.status)}, 'student', '2026-11-01T00:00:00.000Z')`).join(",\n  ")};`);

  const applications = [];
  for (const person of people) {
    if (!person.application) continue;
    if (person.application === "reapplicant") {
      applications.push(applicationRow(person, 1, "withdrawn", "resident", "Plans changed for this period."));
      applications.push(applicationRow(person, 2, "draft", null, null));
      continue;
    }
    const actor = person.application === "withdrawn" ? "resident" : ["rejected", "cancelled", "corrections_required"].includes(person.application) ? "staff" : null;
    const reason = person.application === "corrections_required" ? "Upload a clearer student card."
      : person.application === "rejected" ? "Synthetic rejection reason."
      : person.application === "cancelled" ? "Synthetic cancellation reason."
      : person.application === "withdrawn" ? "Synthetic withdrawal reason."
      : null;
    applications.push(applicationRow(person, 1, person.application, actor, reason));
  }
  if (applications.length) {
    lines.push(`INSERT INTO applications (id, resident_id, academic_session_id, lease_period_id, lease_kind, preferred_room_type_id, application_number, status, submitted_at, decision_notes, correction_request, status_actor, status_reason) VALUES\n  ${applications.join(",\n  ")};`);
  }

  const bookings = [];
  const bookingFor = {
    approved_applicant: ["pending", null, null],
    future_allocation: ["confirmed", "2099-06-01", "2099-12-31"],
    current_resident: ["confirmed", today, "2027-08-31"],
    expired_allocation: ["confirmed", "2026-01-01", "2026-06-30"],
    past_resident: ["completed", "2026-01-01", "2026-06-30"]
  };
  let bookingId = 1;
  for (const person of people) {
    const spec = bookingFor[person.key];
    if (!spec) continue;
    const [status, starts, ends] = spec;
    const room = person.key === "future_allocation" || person.key === "past_resident" || person.key === "expired_allocation" ? 3 : 1;
    bookings.push(`(${bookingId}, ${person.id}, 1, (SELECT id FROM applications WHERE resident_id = ${person.id} AND status = 'approved'), ${quote(`KSM-BKG-${String(9000 + bookingId).padStart(4, "0")}`)}, ${quote(status)}, 200000, 'GHS', ${room}, 1, 'academic_calendar', ${quote(starts)}, ${quote(ends)}, 20000)`);
    person.bookingId = bookingId;
    bookingId += 1;
  }
  lines.push(`INSERT INTO bookings (id, resident_id, academic_session_id, application_id, booking_number, status, total_amount_minor, currency, priced_room_id, lease_period_id, lease_kind, starts_on, ends_on, maintenance_fee_minor) VALUES\n  ${bookings.join(",\n  ")};`);

  const current = people.find((row) => row.key === "current_resident");
  const past = people.find((row) => row.key === "past_resident");
  lines.push(`INSERT INTO payments (id, booking_id, resident_id, payment_reference, status, amount_minor, currency, method, verified_at) VALUES
  (1, ${current.bookingId}, ${current.id}, 'KSM-PAY-9001', 'verified', 220000, 'GHS', 'cash', '2026-11-02T00:00:00.000Z'),
  (2, ${past.bookingId}, ${past.id}, 'KSM-PAY-9002', 'verified', 220000, 'GHS', 'cash', '2026-02-01T00:00:00.000Z');`);
  lines.push(`INSERT INTO receipts (payment_id, receipt_number, status, issued_at) VALUES
  (1, 'KSM-RCP-9001', 'issued', '2026-11-02T00:00:00.000Z'),
  (2, 'KSM-RCP-9002', 'issued', '2026-02-01T00:00:00.000Z');`);

  const future = people.find((row) => row.key === "future_allocation");
  const expired = people.find((row) => row.key === "expired_allocation");
  lines.push(`INSERT INTO allocations (id, booking_id, resident_id, academic_session_id, bed_id, status, starts_on, ends_on) VALUES
  (1, ${future.bookingId}, ${future.id}, 1, 6, 'active', '2099-06-01', '2099-12-31'),
  (2, ${current.bookingId}, ${current.id}, 1, 1, 'active', ${quote(today)}, '2027-08-31'),
  (3, ${past.bookingId}, ${past.id}, 1, 4, 'ended', '2026-01-01', '2026-06-30'),
  (4, ${expired.bookingId}, ${expired.id}, 1, 5, 'active', '2026-01-01', '2026-06-30');`);

  lines.push(`INSERT INTO announcements (id, title, body, audience, severity, status, published_at) VALUES
  (1, 'Synthetic applicant notice', 'For applicants only.', 'applicants', 'normal', 'published', '2026-11-01T00:00:00.000Z'),
  (2, 'Synthetic approved notice', 'For approved applicants only.', 'approved_applicants', 'normal', 'published', '2026-11-01T00:00:00.000Z'),
  (3, 'Synthetic resident notice', 'For current residents only.', 'residents', 'normal', 'published', '2026-11-01T00:00:00.000Z'),
  (4, 'Synthetic everyone notice', 'For every signed-in resident.', 'all', 'normal', 'published', '2026-11-01T00:00:00.000Z');`);
  lines.push(`INSERT INTO announcement_channels (announcement_id, channel, status) VALUES
  (1, 'resident_portal', 'enabled'),
  (2, 'resident_portal', 'enabled'),
  (3, 'resident_portal', 'enabled'),
  (4, 'resident_portal', 'enabled');`);
  lines.push(`INSERT INTO accommodation_enquiries (id, enquiry_number, contact_name, email, preferred_term, message, status) VALUES
  (1, 'KSM-ENQ-9001', 'Synthetic Enquirer', 'enquirer@example.test', 'academic_calendar', 'Synthetic question about a future stay.', 'new');`);

  const sessionRows = [
    ...staff.map((row) => `(${row.id}, ${quote(row.tokenHash)}, 'active', '2099-01-01T00:00:00.000Z')`),
    ...people.map((row) => `(${row.id}, ${quote(row.tokenHash)}, 'active', '2099-01-01T00:00:00.000Z')`)
  ];
  lines.push(`INSERT INTO sessions (user_id, session_token_hash, status, expires_at) VALUES\n  ${sessionRows.join(",\n  ")};`);
  lines.push("UPDATE resident_code_sequence SET next_value = 200 WHERE id = 1;");
  lines.push("UPDATE application_number_sequence SET next_value = 200 WHERE id = 1;");
  lines.push("UPDATE booking_number_sequence SET next_value = 200 WHERE id = 1;");
  lines.push("UPDATE payment_reference_sequence SET next_value = 200 WHERE id = 1;");
  lines.push("UPDATE maintenance_request_sequence SET next_value = 200 WHERE id = 1;");
  lines.push("UPDATE refund_number_sequence SET next_value = 200 WHERE id = 1;");
  lines.push("UPDATE receipt_number_sequence SET next_value = 200 WHERE id = 1;");

  return {
    sql: `${lines.join("\n")}\n`,
    today,
    staff: staff.map(({ tokenHash, ...rest }) => rest),
    people: people.map(({ tokenHash, ...rest }) => rest)
  };
}

function applicationRow(person, nth, status, actor, reason) {
  const number = `KSM-APP-${String(person.id * 10 + nth).padStart(4, "0")}`;
  const submitted = ["draft"].includes(status) ? "NULL" : "'2026-11-15T00:00:00.000Z'";
  const correction = status === "corrections_required" ? quote(reason) : "NULL";
  const notes = ["rejected", "cancelled", "corrections_required"].includes(status) ? quote(reason) : "NULL";
  const reasonSql = reason && status !== "corrections_required" ? quote(reason) : status === "corrections_required" ? quote(reason) : "NULL";
  return `(${person.id * 10 + nth}, ${person.id}, 1, 1, 'academic_calendar', 1, ${quote(number)}, ${quote(status)}, ${submitted}, ${notes}, ${correction}, ${quote(actor)}, ${reasonSql})`;
}

function refuseRemote(argv) {
  const joined = argv.join(" ");
  if (/--remote|--env\s+production|--env\s+staging|kissmet-production|d1 migrations apply/.test(joined)) {
    throw new Error("Refusing: this seed is local-only and must not be applied to staging or production.");
  }
}

async function checkInMemory(sql) {
  const initSqlJs = (await import("sql.js")).default;
  const SQL = await initSqlJs({ locateFile: (file) => path.join(root, "node_modules/sql.js/dist", file) });
  const db = new SQL.Database();
  db.run("PRAGMA foreign_keys = ON;");
  const migrations = fs.readdirSync(path.join(root, "migrations")).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  const expected = ["0001_canonical_schema.sql", "0023_staff_tasks.sql", "0024_application_lifecycle.sql", "0025_room_type_catalog.sql", "0027_accommodation_enquiries.sql", "0028_stage_announcements_and_refund_fee.sql"];
  for (const name of expected) {
    if (!migrations.includes(name)) throw new Error(`Missing migration ${name}`);
  }
  if (migrations.some((name) => name.startsWith("0026_"))) throw new Error("0026 must not exist");
  for (const file of migrations) db.run(fs.readFileSync(path.join(root, "migrations", file), "utf8"));
  db.run(sql);
  const count = db.exec("SELECT COUNT(*) AS n FROM residents")[0].values[0][0];
  if (count !== PEOPLE.length) throw new Error(`Expected ${PEOPLE.length} residents, found ${count}`);
  db.close();
  return migrations.length;
}

async function main(argv) {
  refuseRemote(argv);
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write("Usage: node scripts/lifecycle-synthetic-sql.mjs [--write] [--check]\nLocal only. Refuses --remote, staging, and production.\n");
    return;
  }
  const seed = await buildLifecycleSeed();
  if (argv.includes("--check") || argv.includes("--write")) {
    fs.mkdirSync(path.dirname(SEED_SQL_PATH), { recursive: true });
    fs.writeFileSync(SEED_SQL_PATH, seed.sql);
    fs.writeFileSync(SEED_ACCOUNTS_PATH, `${JSON.stringify({ password: SYNTHETIC_STAFF_PASSWORD, today: seed.today, staff: seed.staff, people: seed.people }, null, 2)}\n`);
  }
  if (argv.includes("--check")) {
    const applied = await checkInMemory(seed.sql);
    process.stdout.write(`Applied ${applied} local migrations and the synthetic seed in memory. Residents: ${PEOPLE.length}.\n`);
  }
  if (argv.includes("--apply-local")) {
    const result = spawnSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--env", "local", "--file", SEED_SQL_PATH], { cwd: root, stdio: "inherit" });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
