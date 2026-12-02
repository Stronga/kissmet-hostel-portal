/**
 * INSERT-ONLY synthetic room type for a later staging application-workflow check.
 *
 * One row: id 9001, code SYN-SHARED. It is not a Kissmet room, capacity, or price.
 * The script never UPDATEs or DELETEs. A matching id or code aborts before the insert.
 * Refuses --remote, staging, and production. --dry-run prints the statements and writes nothing.
 * --check applies them to an in-memory database only.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

export const ROOM_TYPE_FIXTURE = {
  id: 9001,
  code: "SYN-SHARED",
  name: "Synthetic shared room",
  description: "Fixture only. Not a Kissmet room type, capacity, or price."
};

export function roomTypeFixtureSql() {
  const row = ROOM_TYPE_FIXTURE;
  return [
    "-- INSERT-ONLY synthetic room type. Do not run against production.",
    "-- The primary key and the unique code abort this statement if either value already exists.",
    "-- No UPDATE. No DELETE.",
    "BEGIN;",
    "INSERT INTO room_types (id, code, name, description, status)",
    `VALUES (${row.id}, '${row.code}', '${row.name}', '${row.description}', 'active');`,
    "COMMIT;"
  ].join("\n") + "\n";
}

/** Returns the colliding row, or null when the insert is safe. */
export function findRoomTypeCollision(rows) {
  return rows.find((row) => Number(row.id) === ROOM_TYPE_FIXTURE.id || String(row.code) === ROOM_TYPE_FIXTURE.code) ?? null;
}

function refuseRemote(argv) {
  const joined = argv.join(" ");
  if (/--remote|--env\s+production|--env\s+staging|kissmet-production|d1 execute|d1 migrations/.test(joined)) {
    throw new Error("Refusing: this fixture is local-only and must not be applied to staging or production.");
  }
}

async function checkInMemory() {
  const initSqlJs = (await import("sql.js")).default;
  const SQL = await initSqlJs({ locateFile: (file) => path.join(root, "node_modules/sql.js/dist", file) });
  const db = new SQL.Database();
  db.run("PRAGMA foreign_keys = ON;");
  const migrations = fs.readdirSync(path.join(root, "migrations")).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  for (const file of migrations) db.run(fs.readFileSync(path.join(root, "migrations", file), "utf8"));
  const before = db.exec("SELECT id, code FROM room_types WHERE id = 9001 OR code = 'SYN-SHARED'");
  if (before.length) throw new Error("In-memory database already has the synthetic room type.");
  db.run("BEGIN;");
  db.run(
    "INSERT INTO room_types (id, code, name, description, status) VALUES (?, ?, ?, ?, 'active')",
    [ROOM_TYPE_FIXTURE.id, ROOM_TYPE_FIXTURE.code, ROOM_TYPE_FIXTURE.name, ROOM_TYPE_FIXTURE.description]
  );
  db.run("COMMIT;");
  let collided = false;
  try {
    db.run("BEGIN;");
    db.run(
      "INSERT INTO room_types (id, code, name, description, status) VALUES (?, ?, ?, ?, 'active')",
      [ROOM_TYPE_FIXTURE.id, ROOM_TYPE_FIXTURE.code, ROOM_TYPE_FIXTURE.name, ROOM_TYPE_FIXTURE.description]
    );
    db.run("COMMIT;");
  } catch (error) {
    collided = /UNIQUE|PRIMARY|constraint/i.test(error instanceof Error ? error.message : String(error));
    try { db.run("ROLLBACK;"); } catch { /* the failed statement already rolled the transaction back */ }
  }
  if (!collided) throw new Error("A second insert must abort on the id or code collision.");
  const count = db.exec("SELECT COUNT(*) FROM room_types WHERE code = 'SYN-SHARED'")[0].values[0][0];
  if (count !== 1) throw new Error(`Expected one SYN-SHARED row, found ${count}`);
  db.close();
}

async function main(argv) {
  refuseRemote(argv);
  const sql = roomTypeFixtureSql();
  if (argv.includes("--help") || argv.includes("-h") || argv.includes("--dry-run") || argv.length === 0) {
    process.stdout.write(`${sql}\nDry run only. Nothing was written. Use --check for an in-memory apply.\n`);
    return;
  }
  if (argv.includes("--check")) {
    await checkInMemory();
    process.stdout.write("In-memory insert succeeded. A second insert aborted on the collision. No remote database was used.\n");
    return;
  }
  throw new Error("Use --dry-run or --check. This script has no remote apply path.");
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
