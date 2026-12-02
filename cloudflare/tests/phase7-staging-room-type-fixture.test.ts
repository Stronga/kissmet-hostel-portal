import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { findRoomTypeCollision, roomTypeFixtureSql, ROOM_TYPE_FIXTURE } from "../scripts/staging-room-type-fixture.mjs";

const execFileAsync = promisify(execFile);
const script = path.resolve("scripts/staging-room-type-fixture.mjs");

describe("staging room-type fixture", () => {
  it("is insert-only and aborts when the synthetic id or code already exists", async () => {
    const sql = roomTypeFixtureSql().replace(/--.*$/gm, "");
    expect(sql).toContain("INSERT INTO room_types");
    expect(sql).not.toMatch(/\bUPDATE\b|\bDELETE\b/i);
    expect(findRoomTypeCollision([])).toBeNull();
    expect(findRoomTypeCollision([{ id: 1, code: ROOM_TYPE_FIXTURE.code }])?.code).toBe("SYN-SHARED");
    expect(findRoomTypeCollision([{ id: ROOM_TYPE_FIXTURE.id, code: "OTHER" }])?.id).toBe(9001);
    const check = await execFileAsync(process.execPath, [script, "--check"]);
    expect(check.stdout).toContain("second insert aborted");
    await expect(execFileAsync(process.execPath, [script, "--remote"])).rejects.toThrow(/Refusing/);
  });
});