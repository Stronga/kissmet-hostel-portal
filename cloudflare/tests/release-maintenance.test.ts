import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import app, { scheduled } from "../src/index";
import maintenanceWorker from "../src/maintenance-worker";
import { maintenanceActive, maintenanceProtectedBucket } from "../src/maintenance";
import { MikroTikConnectorClient } from "../src/services/mikrotik-connector.client";
import { ArkeselSmsProvider } from "../src/services/arkesel-sms.provider";
import { runAllocationExpiry } from "../src/services/allocation-expiry";
import { AdminRepository } from "../src/repositories/admin.repository";
import type { Env } from "../src/types/bindings";
import { all, createSqlJsD1, openMigratedDatabase, run, readMigrationSql } from "./apply-migrations";

const key = "synthetic-maintenance-verification-key-2026";
async function fixture() {
  const raw = await openMigratedDatabase();
  run(raw,"INSERT INTO users(id,display_name,user_type,status) VALUES(1,'Synthetic Resident','resident','active')");
  run(raw,"INSERT INTO residents(id,user_id,resident_code,first_name,last_name,status) VALUES(1,1,'SYN-FREEZE','Synthetic','Resident','resident')");
  run(raw,"INSERT INTO academic_sessions(id,code,name,starts_on,ends_on,status) VALUES(1,'SYN','Synthetic','2026-01-01','2027-12-31','active')");
  run(raw,"INSERT INTO rooms(id,room_code,capacity,gender_policy,status) VALUES(1,'SYN',1,'any','available')");
  run(raw,"INSERT INTO beds(id,room_id,bed_code,label,status) VALUES(1,1,'SYN-1','1','available')");
  run(raw,"INSERT INTO bookings(id,resident_id,academic_session_id,booking_number,status,total_amount_minor,currency) VALUES(1,1,1,'SYN-BKG','confirmed',100000,'GHS')");
  run(raw,"INSERT INTO allocations(id,booking_id,resident_id,academic_session_id,bed_id,status,starts_on,ends_on) VALUES(1,1,1,1,1,'active','2026-01-01','2026-06-01')");
  const put=vi.fn(async()=>({})); const del=vi.fn(async()=>undefined);
  const bucket={put,delete:del,get:vi.fn(async()=>null),createMultipartUpload:vi.fn(async()=>({uploadPart:put,complete:put,abort:del})),resumeMultipartUpload:vi.fn(()=>({uploadPart:put,complete:put,abort:del}))};
  const env={DB:createSqlJsD1(raw),DOCUMENTS:bucket,APP_ENV:"staging",APP_NAME:"Synthetic staging",MAINTENANCE_VERIFICATION_KEY:key} as unknown as Env;
  function freeze(active=1){run(raw,"UPDATE deployment_maintenance SET active=?,generation=generation+1 WHERE id=1",[active]);}
  function snapshot(){return all<{name:string}>(raw,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'deployment_maintenance' ORDER BY name").map(t=>[t.name,all(raw,`SELECT * FROM ${t.name}`)]);}
  return {raw,env,freeze,snapshot,bucket};
}

describe("Cycle 2A release maintenance enforcement",()=>{
  it("blocks every declared API mutation before auth, validation, audits or rate-limit writes",async()=>{
    const f=await fixture();f.freeze();const before=f.snapshot();let tested=0;
    for(const [file,prefix] of [["auth","/auth"],["admin","/admin"],["public","/public"],["resident","/resident"],["connector","/connector"],["staging","/staging"]]){
      const source=readFileSync(resolve("src/routes",`${file}.routes.ts`),"utf8");
      for(const match of source.matchAll(/\.(post|patch|put|delete)\("([^\"]+)"/g)){
        const path=prefix+match[2].replace(/:[a-zA-Z]+/g,"1");
        const response=await app.fetch(new Request(`https://staging.invalid${path}`,{method:match[1].toUpperCase(),headers:{Authorization:"Bearer synthetic-invalid", "Content-Type":"application/json"},body:"{}"}),f.env);
        expect(response.status,`${match[1]} ${path}`).toBe(503);expect((await response.json() as {error:{code:string}}).error.code).toBe("DEPLOYMENT_MAINTENANCE");tested++;
      }
    }
    expect(tested).toBeGreaterThan(80);expect(f.snapshot()).toEqual(before);expect(f.bucket.put).not.toHaveBeenCalled();f.raw.close();
  });
  it("blocks GET side effects, path variants and method overrides while allowing fixed authorized verification",async()=>{
    const f=await fixture();f.freeze();const before=f.snapshot();
    for(const path of ["/auth/me","/admin/documents/1/content","/resident/me/notifications","/maintenance/verify/","/health/db"]){expect((await app.fetch(new Request('https://staging.invalid'+path),f.env)).status).toBe(503);}
    expect((await app.fetch(new Request('https://staging.invalid/maintenance/verify'),f.env)).status).toBe(403);
    const verified=await app.fetch(new Request('https://staging.invalid/maintenance/verify?sql=DELETE%20FROM%20users',{headers:{"X-Maintenance-Verification-Key":key}}),f.env);expect(verified.status).toBe(200);expect(await verified.json()).toMatchObject({maintenance:true,foreignKeyViolations:0});
    expect((await app.fetch(new Request('https://staging.invalid/health/db',{headers:{"X-Maintenance-Verification-Key":key}}),f.env)).status).toBe(200);
    expect((await app.fetch(new Request('https://staging.invalid/health'),f.env)).status).toBe(200);
    expect(f.snapshot()).toEqual(before);f.raw.close();
  });
  it("enforces database protection independently of request middleware and safely unfreezes",async()=>{
    const f=await fixture();f.freeze();const before=f.snapshot();
    expect(()=>run(f.raw,"UPDATE users SET display_name='Changed' WHERE id=1")).toThrow(/DEPLOYMENT_MAINTENANCE/);
    expect(()=>run(f.raw,"DELETE FROM users WHERE id=1")).toThrow(/DEPLOYMENT_MAINTENANCE/);
    for(const table of all<{name:string}>(f.raw,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'deployment_maintenance'")){
      expect(()=>run(f.raw,`INSERT INTO ${table.name} DEFAULT VALUES`),table.name).toThrow(/DEPLOYMENT_MAINTENANCE/);
    }
    await expect(runAllocationExpiry(new AdminRepository(f.env.DB))).rejects.toThrow(/DEPLOYMENT_MAINTENANCE/);
    expect(()=>run(f.raw,"DELETE FROM deployment_maintenance")).toThrow(/cannot be deleted/);expect(f.snapshot()).toEqual(before);
    f.freeze(0);run(f.raw,"UPDATE users SET display_name='Resumed' WHERE id=1");expect(await maintenanceActive(f.env)).toBe(false);f.raw.close();
  });
  it("does not enqueue scheduled work or dispatch storage, multipart, connector or SMS mutations",async()=>{
    const f=await fixture();const protectedBucket=maintenanceProtectedBucket(f.env);const resumed=protectedBucket.resumeMultipartUpload('synthetic','synthetic');f.freeze();
    const waitUntil=vi.fn();await scheduled({} as ScheduledEvent,f.env,{waitUntil} as unknown as ExecutionContext);expect(waitUntil).not.toHaveBeenCalled();
    await expect(protectedBucket.put('x','x')).rejects.toThrow(/maintenance/);await expect(protectedBucket.delete('x')).rejects.toThrow(/maintenance/);await expect(protectedBucket.createMultipartUpload('x')).rejects.toThrow(/maintenance/);await expect(resumed.uploadPart(1,'x')).rejects.toThrow(/maintenance/);
    const fetcher=vi.fn();const configured={...f.env,MIKROTIK_CONNECTOR_URL:'https://connector.synthetic.invalid',MIKROTIK_CONNECTOR_SECRET:'synthetic',ARKESEL_API_KEY:'synthetic',ARKESEL_SENDER_ID:'SYN'};
    await expect(MikroTikConnectorClient.fromEnv(configured,fetcher).disableUser('synthetic')).rejects.toThrow(/maintenance/);
    await expect(ArkeselSmsProvider.fromEnv(configured,fetcher).sendOtp({phone:'233200000001',code:'000000',expiresInMinutes:5})).rejects.toThrow(/maintenance/);expect(fetcher).not.toHaveBeenCalled();expect(f.bucket.put).not.toHaveBeenCalled();f.raw.close();
  });
  it("keeps the compatibility Worker frozen even with mode off or no maintenance schema",async()=>{
    const raw=await openMigratedDatabase('0031_allocation_expiry.sql');const env={DB:createSqlJsD1(raw),APP_ENV:'staging',APP_NAME:'Synthetic',MAINTENANCE_MODE:'0'} as Env;
    expect(await maintenanceActive(env)).toBe(true);
    expect((await maintenanceWorker.fetch(new Request('https://staging.invalid/auth/staff/login',{method:'POST'}),env)).status).toBe(503);
    expect((await maintenanceWorker.fetch(new Request('https://staging.invalid/health'),env)).status).toBe(200);raw.close();
  });
  it("bootstraps before 0032 and never disables the freeze during migration 0033",async()=>{
    const raw=await openMigratedDatabase('0031_allocation_expiry.sql');raw.run(readFileSync(resolve('release/staging-maintenance-bootstrap.sql'),'utf8'));raw.run(readMigrationSql('0032_document_review_and_notifications.sql'));raw.run(readMigrationSql('0033_deployment_maintenance.sql'));expect(all(raw,"SELECT active FROM deployment_maintenance")).toEqual([{active:1}]);expect(all(raw,'PRAGMA foreign_key_check')).toEqual([]);raw.close();
  });
});
