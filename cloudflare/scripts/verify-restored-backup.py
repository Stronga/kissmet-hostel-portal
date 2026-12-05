"""Compare an isolated local D1 restore against a D1 SQL export; never opens a remote DB.

The source export may contain credentials and personal data. Only hashes and
comparison booleans are emitted. The local D1 file is opened read-only.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sqlite3

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--backup", type=Path, required=True)
parser.add_argument("--local-d1-file", type=Path, required=True)
parser.add_argument("--migration", default="0032_document_review_and_notifications.sql")
parser.add_argument("--report", type=Path, required=True)
args = parser.parse_args()
statements, pending = [], ""
for line in args.backup.read_text(encoding="utf-8").splitlines(True):
    pending += line
    if sqlite3.complete_statement(pending):
        statements.append(pending.strip())
        pending = ""
assert not pending.strip(), "Incomplete SQL export"
tables = [s for s in statements if re.match(r"CREATE TABLE", s, re.I)]
rows = [s for s in statements if re.match(r"(INSERT|DELETE)", s, re.I)]
objects = [s for s in statements if re.match(r"CREATE (UNIQUE )?(INDEX|TRIGGER|VIEW)", s, re.I)]
assert all(s in tables + rows + objects or s.startswith("PRAGMA") for s in statements), "Unexpected export SQL"
baseline = sqlite3.connect(":memory:")
baseline.execute("PRAGMA foreign_keys=ON")
baseline.executescript("BEGIN; PRAGMA defer_foreign_keys=TRUE;\n" + "\n".join(tables + rows + objects) + "\nCOMMIT;")
restored = sqlite3.connect(args.local_d1_file.resolve().as_uri() + "?mode=ro", uri=True)
comparisons = {}
for (table,) in baseline.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"):
    columns = [row[1] for row in baseline.execute(f'PRAGMA table_info("{table}")')]
    query = "SELECT " + ",".join('"' + col + '"' for col in columns) + f' FROM "{table}"'
    if table == "d1_migrations":
        query += " WHERE id <= " + str(baseline.execute("SELECT MAX(id) FROM d1_migrations").fetchone()[0])
    def digest(database):
        serialized = sorted(json.dumps(row, ensure_ascii=True, default=lambda value: value.hex(), separators=(",", ":")) for row in database.execute(query))
        return hashlib.sha256("\n".join(serialized).encode()).hexdigest()
    comparisons[table] = digest(baseline) == digest(restored)
    assert comparisons[table], "Original data differs in " + table
for kind in ("index", "trigger", "view"):
    before = dict(baseline.execute("SELECT name,sql FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%'", [kind]))
    after = dict(restored.execute("SELECT name,sql FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%'", [kind]))
    assert all(after.get(name) == sql for name, sql in before.items()), "Existing " + kind + " changed"
assert not restored.execute("PRAGMA foreign_key_check").fetchall(), "Foreign key failure"
assert restored.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "Integrity failure"
old_names = {row[0] for row in baseline.execute("SELECT name FROM d1_migrations")}
new_names = {row[0] for row in restored.execute("SELECT name FROM d1_migrations")}
assert new_names - old_names == {args.migration}, "Unexpected migration ledger changes"
result = {"backup_sha256": hashlib.sha256(args.backup.read_bytes()).hexdigest(), "original_table_data_equal": comparisons, "existing_schema_objects_preserved": True, "foreign_key_check": [], "integrity_check": "ok", "new_migration_entries": sorted(new_names - old_names), "remote_operations": False}
args.report.write_text(json.dumps(result, indent=2), encoding="utf-8", newline="\n")
print(json.dumps({"tables_compared": len(comparisons), "all_equal": True, "new_migration_entries": sorted(new_names - old_names), "integrity_check": "ok"}))
