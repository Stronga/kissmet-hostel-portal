import { describe, expect, it } from "vitest";
import initSqlJs from "sql.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { get, listMigrationFiles, openMigratedDatabase, readMigrationSql, run } from "./apply-migrations";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("staging recovery shape", () => {
  it("restores a pre-0023 export and shows later migrations are additive", async () => {
    const SQL = await initSqlJs({ locateFile: (file) => path.resolve(here, "../node_modules/sql.js/dist", file) });
    const baseline = new SQL.Database();
    baseline.run("PRAGMA foreign_keys = ON;");
    for (const file of listMigrationFiles()) {
      if (file > "0022_refund_records_credit_notes.sql") break;
      baseline.run(readMigrationSql(file));
    }
    run(baseline, "INSERT INTO users (display_name, user_type, status) VALUES ('Kept', 'resident', 'active')");
    const exported = baseline.export();
    const restored = new SQL.Database(exported);
    expect(get<{ name: string }>(restored, "SELECT display_name AS name FROM users")?.name).toBe("Kept");
    expect(get<{ n: number }>(restored, "SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'staff_tasks'")?.n).toBe(0);

    const upgraded = await openMigratedDatabase();
    const pending = listMigrationFiles().filter((file) => file > "0022_refund_records_credit_notes.sql");
    expect(pending[0]).toBe("0023_staff_tasks.sql");
    expect(pending).not.toContain("0026_maintenance_fee_refund_column.sql");
    expect(pending).toContain("0031_allocation_expiry.sql");
    expect(pending.at(-1)).toBe("0032_document_review_and_notifications.sql");
    expect(get<{ n: number }>(upgraded, "SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'refunds_protect_maintenance_fee'")?.n).toBe(1);
    baseline.close();
    restored.close();
    upgraded.close();
  });
});
