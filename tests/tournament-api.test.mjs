import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {getPlatformProxy} from 'wrangler';
import {migrationStatements} from '../scripts/migration-statements.mjs';

test('tournament workspace and simple registration isolate arrangements and enforce member/admin lifecycle',{timeout:120000},async()=>{
  const directory=mkdtempSync(join(process.cwd(),'.tournament-api-test-'));
  let proxy;
  try {
    proxy=await getPlatformProxy({configPath:'wrangler.jsonc',persist:{path:join(directory,'db')}});
    const db=proxy.env.DB;
    for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort())
      await db.batch(migrationStatements(readFileSync(join('drizzle',file),'utf8')).map(statement=>db.prepare(statement)));
    for(let id=1;id<=4;id++)await db.prepare("INSERT INTO players(id,member_no,name,gender,self_level,pin_hash) VALUES(?,?,?,'M','B','synthetic')").bind(id,`S${id}`,`Synthetic ${id}`).run();
    await db.prepare("INSERT INTO events(id,date,registration_opens_at,registration_closes_at,is_test,test_active) VALUES(100,'2030-12-31','2030-12-01','2030-12-30',1,1)").run();
    globalThis.__tournamentTest={user:null,env:{DB:db,SUPERADMIN_PLAYER_ID:'3'}};
    const outfile=join(directory,'route.mjs');
    await build({entryPoints:['app/api/app/route.ts'],outfile,bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{
      name:'tournament-test-context',setup(builder){
        builder.onResolve({filter:/^next\/(server|headers)$/},args=>({path:`${args.path}.js`,external:true}));
        builder.onResolve({filter:/\/lib\/auth$/},()=>({path:'auth',namespace:'test'}));
        builder.onResolve({filter:/^@opennextjs\/cloudflare$/},()=>({path:'context',namespace:'test'}));
        builder.onLoad({filter:/.*/,namespace:'test'},args=>({resolveDir:process.cwd(),contents:args.path==='auth'
          ? `export * from ${JSON.stringify(resolve('lib/auth.ts'))}; export const currentPlayer=async()=>globalThis.__tournamentTest.user;`
          : 'export const getCloudflareContext=()=>({env:globalThis.__tournamentTest.env});'}));
      },
    }]});
    const {GET,POST}=await import(pathToFileURL(outfile).href);
    const url='https://app.test/api/app?arrangement=nytaarsturnering';
    const get=()=>GET(new Request(url));
    const post=async(body,target=url)=>{
      if(['simple_signup','admin_simple_signup'].includes(body.action)&&!Object.hasOwn(body,'expectedSignupOrder')) {
        const playerId=body.action==='admin_simple_signup'?body.playerId:globalThis.__tournamentTest.user?.id;
        const row=await db.prepare('SELECT signup_order FROM signups WHERE event_id=? AND player_id=?').bind(body.eventId??-1,playerId??-1).first();
        body={...body,expectedSignupOrder:row?.signup_order??null};
      }
      return POST(new Request(target,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
    };
    const as=(id,role='player')=>{globalThis.__tournamentTest.user={id,role,memberNo:`S${id}`,name:`Synthetic ${id}`,pinHash:'synthetic',christinRanking:null,adminLevel:null,isSuperAdmin:id===3&&role==='admin'};};
    assert.equal((await (await get()).json()).arrangement.name,'Nytårsturnering');
    assert.equal((await post({action:'simple_signup'})).status,401);
    as(1);
    const setup={action:'configure_tournament',eventId:null,date:'2030-12-31',config:{firstStart:'15:05',endTime:'17:00',courts:[1,2]},opensDate:'2030-12-01',opensTime:'12:00',closesDate:'2030-12-30',closesTime:'12:00'};
    assert.equal((await post(setup)).status,403);
    as(2,'admin');
    assert.equal((await post({...setup,config:{...setup.config,courts:[]}})).status,400);
    const created=await post(setup);
    assert.equal(created.status,200,JSON.stringify(await created.clone().json()));
    const initial=await created.json(),eventId=initial.event.id;
    assert.equal(initial.event.registrationOverride,'closed','setup does not open registration implicitly');
    assert.equal(initial.event.arrangementId,2);
    for(const action of ['import_kampplan','publish','begin_substitute','confirm_substitute','request_match','signup'])
      assert.equal((await post({action,eventId})).status,409,`${action} cannot enter the weekly workflow from tournament context`);
    assert.equal((await db.prepare('SELECT count(*) AS n FROM events WHERE arrangement_id=2').first()).n,1);
    assert.equal((await post(setup)).status,409,'concurrent setup cannot create another play day');
    const expectedSetup={date:initial.event.date,formatConfig:initial.event.formatConfig,registrationOpensAt:initial.event.registrationOpensAt,registrationClosesAt:initial.event.registrationClosesAt};
    assert.equal((await post({...setup,eventId,expectedSetup,closesTime:'13:00'})).status,200);
    assert.equal((await post({...setup,eventId,expectedSetup})).status,409,'stale setup cannot overwrite registration-only changes');
    assert.equal((await post({action:'set_tournament_registration',eventId,mode:'open'})).status,200);
    as(1);
    const signup={action:'simple_signup',eventId,participating:true,expectedStatus:null};
    assert.equal((await post({...signup,nHours:3})).status,400);
    assert.equal((await post({...signup,playerId:4})).status,403);
    assert.equal((await post({...signup,eventId:100})).status,409);
    assert.equal((await post(signup,'https://app.test/api/app')).status,409,'simple signup requires tournament URL context');
    const enrolled=await post(signup);
    assert.equal(enrolled.status,200,JSON.stringify(await enrolled.clone().json()));
    const memberView=await enrolled.json();
    assert.equal(memberView.signup.status,'active');assert.equal(memberView.signup.signupOrder,1);
    assert.equal(memberView.roster.length,0);assert.equal(memberView.players.length,0);
    assert.deepEqual(memberView.registeredMembers,[{id:1,name:'Synthetic 1'}],'members see only ID/name of active tournament participants');
    assert.equal(memberView.signup.requestedHours,undefined);
    const stored=await db.prepare('SELECT * FROM signups WHERE event_id=? AND player_id=1').bind(eventId).first();
    assert.equal(stored.requested_hours,null);assert.equal(stored.availability,'[]');
    assert.equal((await post(signup)).status,409,'duplicate stale submission must not reset priority');
    assert.equal((await db.prepare('SELECT count(*) AS n FROM signups WHERE event_id=100').first()).n,0);
    await db.prepare("INSERT INTO signups(event_id,player_id,availability,requested_hours) VALUES(100,4,'[]',1)").run();
    assert.deepEqual((await (await get()).json()).registeredMembers,[{id:1,name:'Synthetic 1'}],'weekly registrations do not enter the tournament list');
    globalThis.__tournamentTest.user=null;
    assert.equal((await (await get()).json()).registeredMembers,undefined,'anonymous requests do not receive participant names');
    as(1);
    assert.equal((await post({action:'signup',eventId,nHours:3})).status,409,'weekly signup API cannot be used in tournament context');
    assert.equal((await GET(new Request(`https://app.test/api/app?arrangement=aaben-bane-aften&eventId=${eventId}`))).status,400);
    const explicit=await (await GET(new Request(`${url}&eventId=${eventId}`))).json();
    assert.equal(explicit.event.id,eventId);
    await db.prepare("UPDATE events SET registration_override='closed',registration_closes_at='2000-01-01' WHERE id=?").bind(eventId).run();
    assert.equal((await post({action:'simple_signup',eventId,participating:false,expectedStatus:'active'})).status,200,'member can withdraw after the deadline');
    assert.deepEqual((await (await get()).json()).registeredMembers,[],'withdrawn members disappear from the list');
    assert.equal((await db.prepare('SELECT signup_order FROM signups WHERE id=?').bind(stored.id).first()).signup_order,null);
    assert.equal((await post({...signup,expectedStatus:'cancelled'})).status,400,'closed registration prevents rejoining');
    assert.equal((await post({action:'admin_simple_signup',eventId,playerId:4,participating:true,expectedStatus:null})).status,403);
    as(2,'admin');
    assert.equal((await post({action:'admin_simple_signup',eventId,playerId:1,participating:true,expectedStatus:'cancelled'})).status,200);
    as(1);
    assert.equal((await post({action:'simple_signup',eventId,participating:false,expectedStatus:'active',expectedSignupOrder:999})).status,409,'stale queue positions cannot cancel a later registration');
    as(2,'admin');
    const roster=await (await get()).json();
    assert.equal(roster.roster.length,1);assert.equal(roster.players.length,4);
    assert.ok(roster.players.every(member=>member.pinHash===undefined));
    await db.prepare("UPDATE profile_privacy SET closed_at='2030-01-01' WHERE player_id=4").run();
    assert.equal((await post({action:'admin_simple_signup',eventId,playerId:4,participating:true,expectedStatus:null})).status,404);
    as(3,'admin');
    assert.equal((await post({action:'admin_simple_signup',eventId,playerId:3,participating:true,expectedStatus:null})).status,200,'SuperAdmin uses the same registration');
    const superView=await (await get()).json();
    assert.ok(superView.optimizerDefaults);assert.ok(superView.optimizerPriorities);
    // Simulate job acceptance between the read and the actual member write.
    as(1);
    let injected=false;
    globalThis.__tournamentTest.env.DB=new Proxy(db,{get(target,property){
      if(property==='prepare')return query=>{
        const statement=target.prepare(query);
        if(!query.startsWith('update "signups"'))return statement;
        return new Proxy(statement,{get(stmt,key){
          if(key==='bind')return (...values)=>{
            const bound=stmt.bind(...values);
            return new Proxy(bound,{get(binding,method){
              if(method==='all'||method==='raw')return async(...args)=>{
                if(!injected){injected=true;await db.prepare("INSERT INTO optimizer_jobs(id,event_id,status,snapshot,created_at) VALUES('race',?,'queued','{}','2030-12-30')").bind(eventId).run();}
                return binding[method](...args);
              };
              const value=Reflect.get(binding,method);return typeof value==='function'?value.bind(binding):value;
            }});
          };
          const value=Reflect.get(stmt,key);return typeof value==='function'?value.bind(stmt):value;
        }});
      };
      const value=Reflect.get(target,property);return typeof value==='function'?value.bind(target):value;
    }});
    assert.equal((await post({action:'simple_signup',eventId,participating:false,expectedStatus:'active'})).status,409);
    assert.equal(injected,true);
    globalThis.__tournamentTest.env.DB=db;
    assert.equal((await db.prepare('SELECT status FROM signups WHERE id=?').bind(stored.id).first()).status,'active');
    assert.equal((await post({action:'simple_signup',eventId,participating:false,expectedStatus:'active'})).status,409);
    await db.prepare("UPDATE events SET status='published',planning_in_progress=0 WHERE id=?").bind(eventId).run();
    assert.equal((await (await get()).json()).canWithdraw,false,'publication does not reopen withdrawal');
    assert.equal((await post({action:'simple_signup',eventId,participating:false,expectedStatus:'active'})).status,409);
  } finally {
    delete globalThis.__tournamentTest;
    await proxy?.dispose();
    assert.equal(dirname(resolve(directory)),resolve(process.cwd()));
    assert.ok(directory.includes('.tournament-api-test-'));
    rmSync(directory,{recursive:true,force:true});
  }
});
