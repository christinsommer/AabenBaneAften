import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,rmSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {migrationStatements} from '../scripts/migration-statements.mjs';
import {verifyExport,applyPending,fingerprint} from '../scripts/privacy-backup-lib.mjs';

test('release rehearsal upgrades a pre-arrangement export without changing existing data or queue sequence',()=>{
  const directory=mkdtempSync(join(process.cwd(),'.event-release-test-'));
  const source=new Database(':memory:');
  try {
    source.exec('CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE,applied_at TEXT)');
    for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')&&name<'0025').sort()) {
      for(const statement of migrationStatements(readFileSync(`drizzle/${file}`,'utf8')))source.exec(statement);
      source.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(file);
    }
    source.exec(`INSERT INTO players(id,member_no,name,gender,self_level,pin_hash) VALUES
      (1,'S1','Synthetic One','M','B','synthetic'),(2,'S2','Synthetic Two','K','B','synthetic');
      INSERT INTO events(id,date,registration_opens_at,registration_closes_at,status) VALUES
      (100,'2030-12-31','2030-12-01','2030-12-30','published');
      INSERT INTO signups(id,event_id,player_id,availability,requested_hours) VALUES
      (50,100,1,'["18:00","19:00"]',1),(999,100,2,'[]',0);
      DELETE FROM signups WHERE id=999;
      INSERT INTO matches(event_id,court,start_time,player_ids,locked) VALUES(100,1,'18:00','[1,2]',1);
      INSERT INTO optimizer_jobs(id,event_id,status,snapshot,created_at) VALUES('synthetic-completed',100,'completed','','2030-01-01');`);
    const literal=value=>value===null?'NULL':typeof value==='number'?String(value):`'${String(value).replaceAll("'","''")}'`;
    const tables=source.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
    let dump='PRAGMA foreign_keys=OFF;\n';
    for(const table of tables) {
      dump+=table.sql+';\n';
      for(const row of source.prepare(`SELECT * FROM "${table.name}"`).all())dump+=`INSERT INTO "${table.name}" VALUES(${Object.values(row).map(literal).join(',')});\n`;
    }
    dump+='DELETE FROM sqlite_sequence;\n';
    for(const row of source.prepare('SELECT * FROM sqlite_sequence').all())dump+=`INSERT INTO sqlite_sequence VALUES(${Object.values(row).map(literal).join(',')});\n`;
    for(const {sql} of source.prepare("SELECT sql FROM sqlite_master WHERE type IN ('trigger','index') AND sql IS NOT NULL").all())dump+=sql+';\n';
    const exported=join(directory,'synthetic-before.sql'),restored=join(directory,'rehearsal.sqlite');
    writeFileSync(exported,dump);
    const report=verifyExport(exported,restored);
    assert.equal(report.migrationPreservedExistingData,true);assert.equal(report.repeatable,true);
    assert.equal(report.counts.signups,1);assert.equal(report.counts.matches,1);
    const upgraded=new Database(restored);
    try {
      assert.equal(upgraded.prepare('SELECT arrangement_id FROM events WHERE id=100').get().arrangement_id,1);
      assert.equal(upgraded.prepare('SELECT count(*) n FROM events WHERE arrangement_id=2').get().n,0,'migration creates no actual tournament day');
      assert.equal(upgraded.prepare("SELECT seq FROM sqlite_sequence WHERE name='signups'").get().seq,999);
      assert.deepEqual(upgraded.pragma('foreign_key_check'),[]);assert.equal(upgraded.pragma('integrity_check',{simple:true}),'ok');
      const before=fingerprint(upgraded);applyPending(upgraded);assert.deepEqual(fingerprint(upgraded),before);
      upgraded.exec("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(100,2,'[]',0)");
      assert.ok(upgraded.prepare('SELECT id FROM signups WHERE player_id=2').get().id>999);
    } finally {upgraded.close();}
  } finally {
    source.close();
    assert.equal(dirname(resolve(directory)),resolve(process.cwd()));assert.ok(directory.includes('.event-release-test-'));
    rmSync(directory,{recursive:true,force:true});
  }
});
