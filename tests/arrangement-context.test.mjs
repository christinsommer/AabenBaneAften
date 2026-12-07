import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {getPlatformProxy} from 'wrangler';
import {migrationStatements} from '../scripts/migration-statements.mjs';

test('request-local context isolates same-date arrangements, tests, completed tournaments and registration defaults',{timeout:120000},async()=>{
  const directory=mkdtempSync(join(process.cwd(),'.arrangement-context-test-'));
  let proxy;
  try {
    proxy=await getPlatformProxy({configPath:'wrangler.jsonc',persist:{path:join(directory,'db')}});
    const db=proxy.env.DB;
    for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort())
      await db.batch(migrationStatements(readFileSync(join('drizzle',file),'utf8')).map(statement=>db.prepare(statement)));
    globalThis.__arrangementContextDb=db;
    const outfile=join(directory,'context.mjs');
    await build({entryPoints:['lib/arrangement-context.ts'],outfile,bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{
      name:'arrangement-context-test',setup(builder){
        builder.onResolve({filter:/^@opennextjs\/cloudflare$/},()=>({path:'context',namespace:'test'}));
        builder.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const getCloudflareContext=()=>({env:{DB:globalThis.__arrangementContextDb}});'}));
      },
    }]});
    const {resolveArrangementContext}=await import(pathToFileURL(outfile).href);
    const query=(value='')=>new URLSearchParams(value);
    const now=new Date('2030-12-01T10:00:00Z');
    const empty=await resolveArrangementContext(query('arrangement=nytaarsturnering'),now);
    assert.equal(empty.arrangement.name,'Nytårsturnering');
    assert.equal(empty.event,null,'empty tournament never falls back to weekly');
    await db.prepare("INSERT INTO events(id,arrangement_id,date,registration_opens_at,registration_closes_at) VALUES(100,1,'2030-12-31','2030-12-01','2030-12-30')").run();
    await db.prepare("INSERT INTO events(id,arrangement_id,date,registration_opens_at,registration_closes_at,is_test,test_active) VALUES(200,2,'2030-12-31','2030-12-05','2030-12-29',1,1)").run();
    assert.equal((await resolveArrangementContext(query(),now)).event.id,100,'tournament test cannot replace weekly selection');
    assert.equal((await resolveArrangementContext(query('arrangement=nytaarsturnering'),now)).event.id,200);
    await assert.rejects(()=>resolveArrangementContext(query('arrangement=nytaarsturnering&eventId=100'),now),/valgte arrangement/);
    await assert.rejects(()=>resolveArrangementContext(query('eventId=200'),now),/valgte arrangement/);
    await assert.rejects(()=>resolveArrangementContext(query('arrangement=missing'),now),/findes ikke/);
    await db.prepare('UPDATE events SET is_test=0,test_active=0 WHERE id=200').run();
    const before=await db.prepare('SELECT * FROM events WHERE id=200').first();
    // Future tournament schedule is explicit and must not inherit weekly defaults.
    await resolveArrangementContext(query('arrangement=nytaarsturnering'),now);
    assert.deepEqual(await db.prepare('SELECT * FROM events WHERE id=200').first(),before);
    const afterDate=new Date('2031-01-02T10:00:00Z');
    assert.equal((await resolveArrangementContext(query(),afterDate)).event,null);
    assert.equal((await resolveArrangementContext(query('arrangement=nytaarsturnering'),afterDate)).event.id,200);
    await db.prepare('UPDATE events SET archived=1 WHERE id=200').run();
    await assert.rejects(()=>resolveArrangementContext(query('arrangement=nytaarsturnering&eventId=200'),now),/valgte arrangement/);
    assert.equal((await resolveArrangementContext(query('arrangement=nytaarsturnering'),now)).event,null);
  } finally {
    delete globalThis.__arrangementContextDb;
    await proxy?.dispose();
    assert.equal(dirname(resolve(directory)),resolve(process.cwd()));
    assert.ok(directory.includes('.arrangement-context-test-'));
    rmSync(directory,{recursive:true,force:true});
  }
});
