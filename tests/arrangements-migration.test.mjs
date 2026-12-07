import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {migrationStatements} from '../scripts/migration-statements.mjs';

test('arrangement migration preserves play days and dependent data, scopes dates and enforces single-day integrity',()=>{
  const db=new Database(':memory:');
  try {
    db.pragma('foreign_keys = ON');
    const files=readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort();
    const manifest=JSON.parse(readFileSync('drizzle/checksums.json','utf8'));
    for(const file of files) {
      const source=readFileSync(`drizzle/${file}`,'utf8');
      assert.equal(createHash('sha256').update(source.replaceAll('\r\n','\n')).digest('hex'),manifest[file],file);
      if(file<'0025')for(const statement of migrationStatements(source))db.exec(statement);
    }
    db.prepare("INSERT INTO players(id,member_no,name,gender,self_level,pin_hash) VALUES(1001,'SYN-1001','Synthetic member','K','B','synthetic')").run();
    db.prepare("INSERT INTO events(id,date,registration_opens_at,registration_closes_at,imported_kampplan) VALUES(2001,'2030-12-31','2030-12-01','2030-12-30','[]')").run();
    db.prepare("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(2001,1001,'[\"18:00\",\"19:00\"]',1)").run();
    db.prepare("INSERT INTO matches(event_id,court,start_time,player_ids) VALUES(2001,1,'18:00','[1001,1002]')").run();
    db.prepare("INSERT INTO optimizer_jobs(id,event_id,status,snapshot,created_at) VALUES('synthetic',2001,'queued','{}','2030-12-30')").run();
    const before=Object.fromEntries(['events','players','signups','matches','optimizer_jobs'].map(table=>[table,db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()]));
    db.transaction(()=>{
      for(const statement of migrationStatements(readFileSync('drizzle/0025_many_black_knight.sql','utf8')))db.exec(statement);
    })();
    assert.deepEqual(db.prepare('SELECT * FROM events ORDER BY id').all().map(row=>{
      assert.equal(row.arrangement_id,1);
      const original={...row}; delete original.arrangement_id; return original;
    }),before.events);
    for(const table of ['players','signups','matches','optimizer_jobs'])assert.deepEqual(db.prepare(`SELECT * FROM ${table} ORDER BY id`).all(),before[table],table);
    assert.equal(db.prepare('SELECT arrangement_id FROM events WHERE id=2001').get().arrangement_id,1);
    const insert=db.prepare("INSERT INTO events(arrangement_id,date,registration_opens_at,registration_closes_at) VALUES(?,?,'2030-12-01','2030-12-30')");
    insert.run(2,'2030-12-31');
    assert.throws(()=>insert.run(1,'2030-12-31'),/UNIQUE/);
    assert.throws(()=>insert.run(2,'2031-01-01'),/only one play day/);
    assert.throws(()=>insert.run(999,'2031-01-01'),/Unknown arrangement/);
    assert.throws(()=>db.prepare('UPDATE events SET arrangement_id=2 WHERE id=2001').run(),/cannot change arrangement/);
    assert.throws(()=>db.prepare('DELETE FROM arrangements WHERE id=1').run(),/Cannot delete/);
    assert.throws(()=>db.prepare("UPDATE arrangements SET format='new_year' WHERE id=1").run(),/Cannot change format/);
    // Archive does not permit a second tournament day; history stays attached.
    db.prepare('UPDATE events SET archived=1 WHERE arrangement_id=2').run();
    assert.throws(()=>insert.run(2,'2031-01-01'),/only one play day/);
    db.prepare("UPDATE signups SET status='cancelled',requested_hours=0,signup_order=NULL WHERE event_id=2001").run();
    db.prepare("UPDATE signups SET status='active',requested_hours=1 WHERE event_id=2001").run();
    assert.ok(db.prepare('SELECT signup_order FROM signups WHERE event_id=2001').get().signup_order>0,'queue triggers survive');
    assert.deepEqual(db.pragma('foreign_key_check'),[]);
  } finally {db.close();}
});
