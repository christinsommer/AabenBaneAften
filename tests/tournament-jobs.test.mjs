import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';
import {getPlatformProxy} from 'wrangler';
import {migrationStatements} from '../scripts/migration-statements.mjs';

test('real tournament solver, durable jobs, publication and administrator corrections',{timeout:180000},async()=>{
  const directory=mkdtempSync(join(process.cwd(),'.tournament-jobs-test-'));
  const key='synthetic-tournament-service-key-32-chars';
  const service=spawn('dotnet',[resolve('optimizer-service/bin/Debug/net10.0/OptimizerService.dll'),'--urls','http://127.0.0.1:0'],{env:{...process.env,OPTIMIZER_API_KEY:key},windowsHide:true,stdio:['ignore','pipe','pipe']});
  const originalFetch=globalThis.fetch;
  let proxy;
  try {
    const serviceUrl=await new Promise((accept,reject)=>{
      let output='';
      const timer=setTimeout(()=>reject(new Error('Synthetic solver failed to start')),20000);
      service.once('error',error=>{clearTimeout(timer);reject(error);});
      const read=data=>{output+=data;const found=output.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/);if(found){clearTimeout(timer);accept(found[1]);}};
      service.stdout.on('data',read);service.stderr.on('data',read);
    });
    proxy=await getPlatformProxy({configPath:'wrangler.jsonc',persist:{path:join(directory,'db')}});
    const db=proxy.env.DB;
    for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort())
      await db.batch(migrationStatements(readFileSync(join('drizzle',file),'utf8')).map(statement=>db.prepare(statement)));
    await db.prepare('DELETE FROM events').run();
    await db.prepare(`INSERT INTO events(id,arrangement_id,date,registration_opens_at,registration_closes_at,registration_override,format_config)
      VALUES(100,2,'2030-12-31','2030-12-01T11:00:00.000Z','2030-12-30T11:00:00.000Z','closed',?)`).bind(JSON.stringify({firstStart:'15:05',endTime:'17:00',courts:[1]})).run();
    for(let id=1;id<=6;id++) {
      await db.prepare("INSERT INTO players(id,member_no,name,gender,self_level,pin_hash,christin_ranking,birth_year) VALUES(?,?,?,'M','B','synthetic',5,1980)").bind(id,`S${id}`,`Synthetic ${id}`).run();
      if(id<=4)await db.prepare("INSERT INTO signups(event_id,player_id,requested_hours,availability) VALUES(100,?,NULL,'[]')").bind(id).run();
      await db.prepare('UPDATE players SET email=? WHERE id=?').bind(`synthetic${id}@example.test`,id).run();
    }
    await db.prepare("INSERT INTO events(id,date,registration_opens_at,registration_closes_at,status) VALUES(99,'2026-09-18','2026-09-01','2026-09-17','published')").run();
    await db.prepare("INSERT INTO matches(event_id,court,start_time,player_ids) VALUES(99,1,'18:00','[1,2,3,4]')").run();
    globalThis.__tournamentJobs={user:{id:1,role:'admin',name:'Synthetic 1'},env:{DB:db,SUPERADMIN_PLAYER_ID:'1',OPTIMIZER_URL:'https://optimizer.test',OPTIMIZER_API_KEY:key}};
    let mailed=[];
    globalThis.fetch=async(url,options)=>{
      if(String(url)==='https://optimizer.test/jobs-health')return Response.json({jobProtocol:1});
      if(String(url)==='https://api.resend.com/emails/batch'){mailed=JSON.parse(options.body);return Response.json({data:[]});}
      throw new Error('Unexpected synthetic test request');
    };
    const outfile=join(directory,'routes.mjs');
    await build({stdin:{contents:`export {POST as start} from './app/api/optimizer/jobs/route.ts';export {GET as state,POST as app} from './app/api/app/route.ts';export {POST as editor} from './app/api/optimizer/route.ts';export {POST as mail} from './app/api/plan-email/route.ts';export {runOptimizerJob} from './optimizer-cloudflare/jobs.js';export {loadOptimizerInput} from './lib/optimizer-server.ts';export {GET as pastPlan} from './app/api/past-plan/route.ts';`,resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{
      name:'synthetic-context',setup(builder){
        builder.onResolve({filter:/^next\/(server|headers)$/},args=>({path:`${args.path}.js`,external:true}));
        builder.onResolve({filter:/\/lib\/auth$/},()=>({path:'auth',namespace:'test'}));
        builder.onResolve({filter:/^@opennextjs\/cloudflare$/},()=>({path:'context',namespace:'test'}));
        builder.onLoad({filter:/.*/,namespace:'test'},args=>({resolveDir:process.cwd(),contents:args.path==='auth'?`export * from ${JSON.stringify(resolve('lib/auth.ts'))};export const currentPlayer=async()=>globalThis.__tournamentJobs.user;`:'export const getCloudflareContext=()=>({env:globalThis.__tournamentJobs.env});'}));
      },
    }]});
    const routes=await import(pathToFileURL(outfile).href);
    const request=(path,body)=>new Request(`https://app.test/api/${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const state=async()=> (await routes.state(new Request('https://app.test/api/app?arrangement=nytaarsturnering'))).json();
    const app=body=>routes.app(request('app?arrangement=nytaarsturnering',{eventId:100,...body}));
    const admin=()=>{globalThis.__tournamentJobs.user={id:1,role:'admin',name:'Synthetic 1'};};
    const member=()=>{globalThis.__tournamentJobs.user={id:1,role:'player',name:'Synthetic 1'};};
    const begin=async()=>{
      const response=await routes.start(request('optimizer/jobs',{eventId:100}));
      assert.equal(response.status,202,JSON.stringify(await response.clone().json()));
      return (await response.json()).job;
    };
    let responseTransform=value=>value;
    const run=async job=>routes.runOptimizerJob({DB:db,OPTIMIZER_API_KEY:key,OPTIMIZER:{getByName:()=>({fetch:async request=>{
      const input=await request.json();assert.equal(input.format,'new_year');assert.deepEqual(input.history,[]);
      const response=await originalFetch(serviceUrl+'/solve',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${key}`},body:JSON.stringify(input)});
      return response.ok?Response.json(responseTransform(await response.json())):response;
    }})}},job.id,{do:async(_name,...args)=>args.at(-1)()});
    const jobState=job=>db.prepare('SELECT * FROM optimizer_jobs WHERE id=?').bind(job.id).first();
    const enroll=async(id,participating=true)=>{
      const row=await db.prepare('SELECT status,signup_order FROM signups WHERE event_id=100 AND player_id=?').bind(id).first();
      return app({action:'admin_simple_signup',playerId:id,participating,expectedStatus:row?.status??null,expectedSignupOrder:row?.signup_order??null});
    };
    const first=await begin();
    assert.equal((await state()).optimizerRunning,true);
    assert.equal((await enroll(5)).status,409,'admin edits blocked while a job runs');
    member();assert.equal((await app({action:'simple_signup',participating:false,expectedStatus:'active',expectedSignupOrder:1})).status,409);admin();
    await run(first);assert.equal((await jobState(first)).status,'completed');
    let view=await state();
    assert.equal(view.allocatedMatches,3);assert.equal(view.planOutdated,false);assert.equal(view.optimizerRunning,false);
    assert.deepEqual(view.importedMatches.map(row=>row.B),['15:40','16:20','17:00']);
    assert.ok(view.roster.every(row=>row.assigned===3));
    const edit=await routes.editor(request('optimizer',{action:'edit_context',eventId:100}));
    assert.equal(edit.status,200);const context=await edit.json();assert.equal(context.players.length,4,'no unregistered manual candidates');
    const saved=await routes.editor(request('optimizer',{action:'save_edit',eventId:100,fingerprint:context.fingerprint,matches:context.matches}));
    assert.equal(saved.status,200,JSON.stringify(await saved.clone().json()));
    view=await state();assert.equal(view.allocatedMatches,3);assert.equal(view.planOutdated,false);
    assert.equal((await app({action:'publish_tournament',planRevision:'stale'})).status,409);
    assert.equal((await app({action:'publish_tournament',planRevision:view.planRevision})).status,200);
    globalThis.__tournamentJobs.env.RESEND_API_KEY='synthetic-key';
    const mail=()=>routes.mail(request('plan-email',{eventId:100,requestId:crypto.randomUUID()}));
    const sent=await mail();assert.equal(sent.status,200,JSON.stringify(await sent.clone().json()));
    assert.equal(mailed.length,4);assert.match(mailed[0].subject,/Nytårsturnering/);assert.match(mailed[0].text,/arrangement=nytaarsturnering&eventId=100/);
    member();assert.equal((await state()).ownMatches.length,3);assert.equal((await state()).canWithdraw,false);admin();
    assert.equal((await enroll(5)).status,200,'administrator may correct a published roster');
    assert.equal((await mail()).status,409,'outdated tournament plans cannot be emailed');
    member();view=await state();assert.equal(view.planOutdated,true);assert.equal(view.importedMatches.length,0);assert.equal(view.canWithdraw,false);admin();
    assert.equal((await enroll(6)).status,200);
    const second=await begin();await run(second);assert.equal((await jobState(second)).status,'completed');
    view=await state();assert.equal(view.allocatedMatches,2);assert.ok(view.roster.every(row=>row.assigned===2));
    assert.equal((await app({action:'publish_tournament',planRevision:view.planRevision})).status,200);
    assert.equal((await enroll(6,false)).status,200);
    const before=await db.prepare('SELECT imported_kampplan FROM events WHERE id=100').first();
    const third=await begin();await run(third);
    assert.equal((await jobState(third)).status,'failed');assert.match((await jobState(third)).error,/hverken.*tre.*to/);
    assert.deepEqual(await db.prepare('SELECT imported_kampplan FROM events WHERE id=100').first(),before,'failed solver preserves previous plan');
    assert.equal((await enroll(6)).status,200,'admin may fix a failed calculation');
    const fourth=await begin();responseTransform=result=>({...result,formatProtocol:undefined});await run(fourth);
    assert.equal((await jobState(fourth)).status,'failed');assert.match((await jobState(fourth)).error,/opdateres/);
    const legacyJob=await begin();
    const legacySnapshot=JSON.parse((await jobState(legacyJob)).snapshot);delete legacySnapshot.input.tournamentTiming;
    await db.prepare('UPDATE optimizer_jobs SET snapshot=? WHERE id=?').bind(JSON.stringify(legacySnapshot),legacyJob.id).run();
    await run(legacyJob);assert.equal((await jobState(legacyJob)).status,'failed');
    assert.match((await jobState(legacyJob)).error,/tidsopsætning/,'old in-flight tournament jobs are rejected rather than reinterpreted');
    view=await state();
    const setup={action:'configure_tournament',date:view.event.date,config:{...view.tournamentConfig,courts:[1,2]},opensDate:'2030-12-01',opensTime:'12:00',closesDate:'2030-12-30',closesTime:'12:00',expectedSetup:{date:view.event.date,formatConfig:view.event.formatConfig,registrationOpensAt:view.event.registrationOpensAt,registrationClosesAt:view.event.registrationClosesAt}};
    assert.equal((await app({...setup,date:'2031-01-01'})).status,409,'play date remains fixed after calculation starts');
    const fifth=await begin();
    assert.equal((await app(setup)).status,409,'court edits blocked while queued');
    await run(fifth);
    assert.equal((await app(setup)).status,200,'court corrections allowed after failed calculation');
    view=await state();
    const rescheduled=await app({...setup,config:{...setup.config,startTime:'13:55',endTime:'16:00'},expectedSetup:{...setup.expectedSetup,formatConfig:view.event.formatConfig}});
    assert.equal(rescheduled.status,200,'administrators may correct the playing window between calculations');
    member();assert.equal((await state()).canWithdraw,false);assert.equal((await state()).importedMatches.length,0);
    admin();
    await db.prepare("UPDATE events SET date='2026-09-25' WHERE id=100").run();
    await db.prepare("INSERT INTO events(id,date,registration_opens_at,registration_closes_at,registration_override) VALUES(98,'2031-01-03','2030-12-01','2030-12-30','closed')").run();
    for(let id=1;id<=4;id++)await db.prepare('INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(98,?,?,1)').bind(id,JSON.stringify(['18:00','19:00'])).run();
    const weekly=await routes.loadOptimizerInput(98,undefined,true,false,true);
    assert.deepEqual(weekly.input.history.map(round=>round.date),['2026-09-18'],'weekly optimization excludes published tournament history');
    const historical=()=>routes.pastPlan(new Request('https://app.test/api/past-plan?eventId=100'));
    const importedHistory=await historical();assert.equal(importedHistory.status,200);
    assert.deepEqual((await importedHistory.json()).rows.map(row=>row.B),['15:40','16:20','17:00']);
    await db.prepare("UPDATE events SET imported_kampplan='' WHERE id=100").run();
    const nativeHistory=await historical();assert.equal(nativeHistory.status,200);
    assert.deepEqual((await nativeHistory.json()).rows.map(row=>row.B),['15:40','16:20','17:00'],'historical native fallback uses tournament duration');
    // Same slots, different durations: stale publication must still be rejected.
    await db.prepare("UPDATE events SET date='2030-12-31',status='draft',imported_kampplan=? WHERE id=100").bind(before.imported_kampplan).run();
    view=await state();
    const change=async config=>{
      const current=await state();
      return app({...setup,config,expectedSetup:{date:current.event.date,formatConfig:current.event.formatConfig,registrationOpensAt:current.event.registrationOpensAt,registrationClosesAt:current.event.registrationClosesAt}});
    };
    assert.equal((await change({startTime:'14:50',endTime:'17:00',roundCount:3,matchMinutes:25,intervalMinutes:15,courts:[1]})).status,200);
    view=await state();assert.equal(view.planOutdated,true);
    assert.equal((await app({action:'publish_tournament',planRevision:view.planRevision})).status,409,'duration changes invalidate a plan even when all slot starts are unchanged');
    await db.prepare("UPDATE events SET status='published' WHERE id=100").run();
    assert.equal((await mail()).status,409,'stale duration metadata blocks email as well as publication');
    await db.prepare("UPDATE events SET status='draft' WHERE id=100").run();
    assert.equal((await enroll(5,false)).status,200);assert.equal((await enroll(6,false)).status,200);
    assert.equal((await change({startTime:'15:00',endTime:'17:00',roundCount:4,matchMinutes:20,intervalMinutes:10,courts:[1]})).status,200);
    responseTransform=result=>result;
    const dynamic=await begin();await run(dynamic);assert.equal((await jobState(dynamic)).status,'completed');
    view=await state();assert.equal(view.planOutdated,false);assert.equal(view.allocatedMatches,3);
    assert.ok(view.roster.filter(row=>row.status==='active').every(row=>row.assigned===3));
    assert.ok(view.importedMatches.every(row=>{
      const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));return minutes(row.B)-minutes(row.A)===20;
    }));
    assert.equal((await app({action:'publish_tournament',planRevision:view.planRevision})).status,200);
    await db.prepare('UPDATE events SET format_config=? WHERE id=100').bind(JSON.stringify({firstStart:'16:00',endTime:'17:30',courts:[1]})).run();
    view=await state();assert.equal(view.scheduleNeedsUpdate,true);assert.equal(view.isOpen,false,'legacy short window remains readable but cannot open registration');


  } finally {
    globalThis.fetch=originalFetch;delete globalThis.__tournamentJobs;
    service.kill();await proxy?.dispose();
    assert.equal(dirname(resolve(directory)),resolve(process.cwd()));assert.ok(directory.includes('.tournament-jobs-test-'));
    rmSync(directory,{recursive:true,force:true});
  }
});
