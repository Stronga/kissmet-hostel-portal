import { it, expect, vi } from 'vitest';
import type { Database } from 'sql.js';
import { AdminRepository } from '../src/repositories/admin.repository';
import { AdminService } from '../src/services/admin.service';
import { openMigratedDatabase, createSqlJsD1, run, get, all } from '../tests/apply-migrations';
import type { AuthUser } from '../src/auth/context';
const actor: AuthUser = { id: 1, userType: 'staff', displayName: 'Manager', email: null, role: 'super_admin', staffId: 1, residentId: null, sessionId: 1 };
function seed(db: Database) {
    run(db, `INSERT INTO roles(id,code,name) VALUES(1,'super_admin','Super Admin')`);
    run(db, `INSERT INTO users(id,display_name,user_type,status) VALUES(1,'Manager','staff','active'),(10,'Resident','resident','active'),(20,'Other','resident','active')`);
    run(db, `INSERT INTO staff(id,user_id,role_id,staff_code,status) VALUES(1,1,1,'MANAGER','active')`);
    run(db, `INSERT INTO residents(id,user_id,resident_code,first_name,last_name,resident_kind,status) VALUES(1,10,'SYN-ONE','One','Resident','non_student','applicant'),(2,20,'SYN-TWO','Two','Resident','non_student','applicant')`);
    run(db, `INSERT INTO academic_sessions(id,code,name,starts_on,ends_on,status) VALUES(1,'SYN-AC','Synthetic session','2026-01-01','2099-12-31','active')`);
    run(db, `INSERT INTO lease_periods(id,kind,academic_session_id,code,name,starts_on,ends_on,status) VALUES(1,'academic_calendar',1,'SYN-PERIOD','Synthetic period','2026-01-01','2099-12-31','active')`);
    run(db, `INSERT INTO applications(id,resident_id,academic_session_id,application_number,status) VALUES(1,1,1,'SYN-APP-1','approved'),(2,2,1,'SYN-APP-2','under_review')`);
    run(db, `INSERT INTO bookings(id,resident_id,academic_session_id,application_id,booking_number,status,total_amount_minor,maintenance_fee_minor,lease_period_id,currency) VALUES(1,1,1,1,'SYN-BKG-1','pending',100000,1000,1,'GHS')`);
    run(db, `INSERT INTO documents(id,owner_user_id,resident_id,application_id,document_type,status,r2_bucket,r2_key,original_filename,content_type) VALUES(1,10,1,1,'ghana_card','uploaded','DOCUMENTS','one','one.pdf','application/pdf'),(2,20,2,2,'ghana_card','uploaded','DOCUMENTS','two','two.pdf','application/pdf')`);
}
it('STR2-011 duplicate Other identity must not leave an orphan user', async () => {
    const raw = await openMigratedDatabase();
    seed(raw);
    const svc = new AdminService(new AdminRepository(createSqlJsD1(raw)));
    const data = { displayName: 'Synthetic verification', firstName: 'Synthetic', lastName: 'Verification', institutionId: null, ghanaCardNumber: 'GHA-123456789-0' };
    await svc.createResident(actor, data);
    const before = get<{
        n: number;
    }>(raw, 'SELECT COUNT(*) n FROM users')!.n;
    await expect(svc.createResident(actor, data)).rejects.toThrow(/already registered/);
    const after = get<{
        n: number;
    }>(raw, 'SELECT COUNT(*) n FROM users')!.n;
    raw.close();
    expect(after).toBe(before);
});
async function fixture() {
    const raw = await openMigratedDatabase();
    seed(raw);
    run(raw, "INSERT INTO institutions(id,code,name,status) VALUES(1,'SYN-INST','Synthetic institution','active')");
    const repo = new AdminRepository(createSqlJsD1(raw));
    return { raw, repo, svc: new AdminService(repo) };
}
const other = { displayName: 'Synthetic new resident', firstName: 'Synthetic', lastName: 'Resident', institutionId: null, ghanaCardNumber: 'GHA-987654321-0' };
const counts = (db: Database) => get(db, 'SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(*) FROM residents) residents,(SELECT COUNT(*) FROM audit_logs) audits');
const orphanCount = (db: Database) => get<{
    n: number;
}>(db, "SELECT COUNT(*) n FROM users u LEFT JOIN residents r ON r.user_id=u.id WHERE u.user_type='resident' AND r.id IS NULL")!.n;
it('creates a linked active user/applicant with unverified phone, generated code and existing safe audit', async () => {
    const { raw, svc } = await fixture();
    const created = await svc.createResident(actor, { ...other, phone: '233200000001' });
    const row = get<any>(raw, 'SELECT * FROM residents WHERE id=?', [Number(created!.id)])!;
    const user = get<any>(raw, 'SELECT * FROM users WHERE id=?', [row.user_id])!;
    expect(row).toMatchObject({ status: 'applicant', resident_kind: 'non_student', phone_verified_at: null });
    expect(row.resident_code).toMatch(/^KSM-RES-\d{4}$/);
    expect(user).toMatchObject({ user_type: 'resident', status: 'active', phone: '233200000001', password_hash: null });
    expect(orphanCount(raw)).toBe(0);
    const logs = all<any>(raw, "SELECT metadata_json FROM audit_logs WHERE action='admin.resident.create'");
    expect(logs).toHaveLength(1);
    expect(logs[0].metadata_json).not.toContain(other.ghanaCardNumber);
    raw.close();
});
it('rolls back a duplicate listed student identity without a new user or audit', async () => {
    const { raw, svc } = await fixture();
    const data = { ...other, institutionId: 1, studentId: 'SYN-STUDENT', ghanaCardNumber: null };
    await svc.createResident(actor, data);
    const before = counts(raw);
    await expect(svc.createResident(actor, data)).rejects.toThrow(/UNIQUE/);
    expect(counts(raw)).toEqual(before);
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
it.each([{ gender: 'invalid' }, { status: 'invalid' }, { institutionId: 99999, studentId: 'SYN-MISSING', ghanaCardNumber: null }])('rolls back user on failed resident CHECK or foreign key insertion %j', async (invalid) => {
    const { raw, svc } = await fixture();
    const before = counts(raw);
    await expect(svc.createResident(actor, { ...other, ...invalid })).rejects.toThrow();
    expect(counts(raw)).toEqual(before);
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
it('rolls back user when a resident insertion trigger aborts', async () => {
    const { raw, svc } = await fixture();
    run(raw, "CREATE TRIGGER reject_synthetic_resident BEFORE INSERT ON residents WHEN NEW.first_name='Fail' BEGIN SELECT RAISE(ABORT,'Synthetic resident insert refused'); END");
    const before = counts(raw);
    await expect(svc.createResident(actor, { ...other, firstName: 'Fail' })).rejects.toThrow(/Synthetic resident insert refused/);
    expect(counts(raw)).toEqual(before);
    raw.close();
});
it.each(['email', 'phone'] as const)('does not insert a resident if the user %s already exists', async (field) => {
    const { raw, svc } = await fixture();
    const data = { ...other, [field]: field === 'phone' ? '233200000002' : 'synthetic@example.test' };
    await svc.createResident(actor, data);
    const before = counts(raw);
    await expect(svc.createResident(actor, { ...data, ghanaCardNumber: 'GHA-876543210-0' })).rejects.toThrow(/UNIQUE/);
    expect(counts(raw)).toEqual(before);
    raw.close();
});
it('retries resident-code collision without orphaning the rolled-back user', async () => {
    const { raw, svc } = await fixture();
    await svc.createResident(actor, other);
    run(raw, 'UPDATE resident_code_sequence SET next_value=1 WHERE id=1');
    const before = counts(raw)!;
    const created = await svc.createResident(actor, { ...other, ghanaCardNumber: 'GHA-876543210-0' });
    expect(created!.resident_code).toBe('KSM-RES-0002');
    expect(counts(raw)).toEqual({ users: Number(before.users) + 1, residents: Number(before.residents) + 1, audits: Number(before.audits) + 1 });
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
it('exhausted resident-code retries roll back every attempted user', async () => {
    const { raw, repo, svc } = await fixture();
    const first = await svc.createResident(actor, other);
    const code = vi.spyOn(repo, 'allocateResidentCode').mockResolvedValue(String(first!.resident_code));
    const before = counts(raw);
    await expect(svc.createResident(actor, { ...other, ghanaCardNumber: 'GHA-876543210-0' })).rejects.toThrow(/resident_code/);
    expect(code).toHaveBeenCalledTimes(3);
    expect(counts(raw)).toEqual(before);
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
async function simultaneous(repo: AdminRepository) {
    const original = repo.batch.bind(repo);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let arrivals = 0;
    vi.spyOn(repo, 'batch').mockImplementation(async (statements) => { if (++arrivals === 2)
        release(); await gate; return original(statements); });
}
it.each(['other', 'student'])('concurrent duplicate %s identity commits one pair and one audit, with no orphan', async (kind) => {
    const { raw, repo, svc } = await fixture();
    await simultaneous(repo);
    const data = kind === 'other' ? other : { ...other, institutionId: 1, studentId: 'SYN-RACE', ghanaCardNumber: null };
    const before = counts(raw)!;
    const outcomes = await Promise.allSettled([svc.createResident(actor, data), svc.createResident(actor, data)]);
    expect(outcomes.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter(x => x.status === 'rejected')).toHaveLength(1);
    expect(counts(raw)).toEqual({ users: Number(before.users) + 1, residents: Number(before.residents) + 1, audits: Number(before.audits) + 1 });
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
it('concurrent distinct registrations retain their own user/resident linkage', async () => {
    const { raw, repo, svc } = await fixture();
    await simultaneous(repo);
    const values = await Promise.all([svc.createResident(actor, { ...other, firstName: 'Alpha', displayName: 'Alpha' }), svc.createResident(actor, { ...other, ghanaCardNumber: 'GHA-876543210-0', firstName: 'Beta', displayName: 'Beta' })]);
    expect(new Set(values.map(r => r!.id)).size).toBe(2);
    const pairs = all<any>(raw, "SELECT r.first_name,u.display_name FROM residents r JOIN users u ON u.id=r.user_id WHERE r.first_name IN ('Alpha','Beta') ORDER BY r.first_name");
    expect(pairs).toEqual([{ first_name: 'Alpha', display_name: 'Alpha' }, { first_name: 'Beta', display_name: 'Beta' }]);
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
it.each(['email', 'phone'] as const)('concurrent duplicate user %s keeps exactly one user/resident pair', async (field) => {
    const { raw, repo, svc } = await fixture();
    await simultaneous(repo);
    const identity = field === 'email' ? 'race@example.test' : '233200000003';
    const before = counts(raw)!;
    const outcomes = await Promise.allSettled([svc.createResident(actor, { ...other, [field]: identity }), svc.createResident(actor, { ...other, ghanaCardNumber: 'GHA-876543210-0', [field]: identity })]);
    expect(outcomes.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter(x => x.status === 'rejected')).toHaveLength(1);
    expect(counts(raw)).toEqual({ users: Number(before.users) + 1, residents: Number(before.residents) + 1, audits: Number(before.audits) + 1 });
    expect(orphanCount(raw)).toBe(0);
    raw.close();
});
it('identity validation failure does not allocate a code or insert either record', async () => {
    const { raw, repo, svc } = await fixture();
    const allocation = vi.spyOn(repo, 'allocateResidentCode');
    const before = counts(raw);
    await expect(svc.createResident(actor, { ...other, ghanaCardNumber: null })).rejects.toThrow(/Ghana Card/);
    expect(allocation).not.toHaveBeenCalled();
    expect(counts(raw)).toEqual(before);
    raw.close();
});
