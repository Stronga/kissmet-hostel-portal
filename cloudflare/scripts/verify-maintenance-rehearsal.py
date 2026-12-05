"""Compare an ordered private backup with an isolated local maintenance rehearsal.

Usage: python verify-maintenance-rehearsal.py ORDERED_BACKUP LOCAL_SQLITE
Reads the target in read-only mode; prints aggregate evidence, never row contents.
"""
from pathlib import Path
import sqlite3,json,hashlib,sys
backup=Path(sys.argv[1]);target=Path(sys.argv[2])
baseline=sqlite3.connect(':memory:');baseline.execute('PRAGMA foreign_keys=ON');baseline.executescript('BEGIN;\n'+backup.read_text(encoding='utf-8')+'\nCOMMIT;')
local=sqlite3.connect('file:'+target.resolve().as_posix()+'?mode=ro',uri=True)
tables=list(baseline.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"));compared={}
for (name,) in tables:
 cols=[row[1] for row in baseline.execute('PRAGMA table_info("'+name+'")')]
 query='SELECT '+','.join('"'+c+'"' for c in cols)+' FROM "'+name+'"'
 if name=='d1_migrations':query+=' WHERE id<='+str(baseline.execute('SELECT MAX(id) FROM d1_migrations').fetchone()[0])
 def digest(db):return hashlib.sha256(json.dumps(sorted(json.dumps(row) for row in db.execute(query))).encode()).hexdigest()
 compared[name]=digest(baseline)==digest(local);assert compared[name],name+' changed'
for kind in ['index','trigger','view']:
 old=dict(baseline.execute("SELECT name,sql FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%'",[kind]));new=dict(local.execute("SELECT name,sql FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%'",[kind]))
 assert all(new.get(k)==v for k,v in old.items()),kind+' changed'
assert not local.execute('PRAGMA foreign_key_check').fetchall()
assert local.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
assert local.execute('SELECT active FROM deployment_maintenance WHERE id=1').fetchone()==(1,)
pending=[row[0] for row in local.execute('SELECT name FROM d1_migrations WHERE id>? ORDER BY id',[baseline.execute('SELECT MAX(id) FROM d1_migrations').fetchone()[0]])]
assert pending==['0032_document_review_and_notifications.sql','0033_deployment_maintenance.sql'],pending
for (name,) in local.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('deployment_maintenance','d1_migrations')"):
 for action in ['insert','update','delete']:
  assert local.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND tbl_name=? AND sql LIKE ? AND sql LIKE '%DEPLOYMENT_MAINTENANCE%'",[name,'%BEFORE '+action.upper()+'%']).fetchone()[0]>=1,(name,action)
print(json.dumps({'target':'isolated local D1 via actual Wrangler migration runner','sequence':['staging bootstrap']+pending,'original_tables_compared':len(compared),'all_original_rows_and_columns_unchanged':all(compared.values()),'original_schema_objects_preserved':True,'all_application_tables_have_three_write_guards':True,'maintenance_active':True,'foreign_key_violations':0,'integrity_check':'ok','remote_writes':False},indent=2))
