import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import {readFileSync,readdirSync} from 'node:fs';
import {migrationStatements} from '../scripts/migration-statements.mjs';

test('simple signup migration preserves rows, IDs, queue triggers, high-water mark and closed-profile protection',()=>{
  const db=new Database(':memory:');
  try {
    db.pragma('foreign_keys=ON');
    for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')&&name<'0026').sort())
      for(const statement of migrationStatements(readFileSync(`drizzle/${file}`,'utf8')))db.exec(statement);
    for(const id of [1,2,3])db.prepare("INSERT INTO players(id,member_no,name,gender,self_level,pin_hash) VALUES(?,?,?,'M','B','synthetic')").run(id,`S${id}`,`Synthetic ${id}`);
    db.prepare("INSERT INTO events(id,arrangement_id,date,registration_opens_at,registration_closes_at) VALUES(100,1,'2030-12-31','2030-12-01','2030-12-30'),(200,2,'2030-12-31','2030-12-01','2030-12-30')").run();
    db.prepare("INSERT INTO signups(id,event_id,player_id,availability,requested_hours) VALUES(10,100,1,'[\"18:00\",\"19:00\"]',1),(999,100,2,'[]',0)").run();
    db.prepare('DELETE FROM signups WHERE id=999').run();
    const before=db.prepare('SELECT * FROM signups').all();
    db.transaction(()=>{for(const statement of migrationStatements(readFileSync('drizzle/0026_last_bedlam.sql','utf8')))db.exec(statement);})();
    assert.deepEqual(db.prepare('SELECT * FROM signups').all(),before);
    assert.equal(db.prepare("SELECT seq FROM sqlite_sequence WHERE name='signups'").get().seq,999);
    db.prepare("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(200,1,'[]',NULL)").run();
    const first=db.prepare('SELECT * FROM signups WHERE event_id=200').get();
    assert.ok(first.id>999);assert.equal(first.signup_order,1);assert.equal(first.requested_hours,null);
    db.prepare("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(200,2,'[]',NULL)").run();
    db.prepare("UPDATE signups SET status='cancelled',signup_order=NULL WHERE event_id=200 AND player_id=1").run();
    db.prepare("UPDATE signups SET status='active' WHERE event_id=200 AND player_id=1").run();
    assert.equal(db.prepare('SELECT signup_order FROM signups WHERE id=?').get(first.id).signup_order,3);
    assert.throws(()=>db.prepare("UPDATE signups SET requested_hours=2 WHERE id=?").run(first.id),/Invalid simple registration/);
    assert.throws(()=>db.prepare("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(100,2,'[]',NULL)").run(),/requires hours/);
    db.prepare("UPDATE profile_privacy SET closed_at='2030-01-01' WHERE player_id=3").run();
    assert.throws(()=>db.prepare("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(200,3,'[]',NULL)").run(),/Closed profile/);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE '__signup%'").get().n,0);
    assert.deepEqual(db.pragma('foreign_key_check'),[]);
  } finally {db.close();}
});
