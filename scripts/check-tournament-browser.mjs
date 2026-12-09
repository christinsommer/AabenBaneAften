// Isolated UI verification: all API responses are synthetic and intercepted.
// No Next server, club database, configuration changes, or email service.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {compile} from '@tailwindcss/node';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';

const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
assert.ok(existsSync(edge),'Microsoft Edge is required');
const artifacts=resolve('.data/tournament-browser');mkdirSync(artifacts,{recursive:true});
const profile=mkdtempSync(join(artifacts,'profile-'));
const source=`
import React from 'react';import {createRoot} from 'react-dom/client';import OpenBaneApp from './app/open-bane-app';
import {algorithmWeightDefaults} from './lib/optimizer';import {optimizerHelp} from './lib/optimizer-settings';
import {defaultOptimizerPriorities} from './lib/optimizer-priorities';
import {defaultPlayTimes,buildPlaySchedule} from './lib/play-schedule';import {defaultCourtOrder} from './lib/court-order';
const role=new URLSearchParams(location.search).get('role')??sessionStorage.getItem('role')??'player';sessionStorage.setItem('role',role);
const user={id:1,name:'Synthetic Member',firstName:'Synthetic',lastName:'Member',memberNo:'S1',birthYear:1980,gender:'M',selfLevel:'B',christinRanking:5,email:'synthetic@example.test',role:role==='player'?'player':'admin',isSuperAdmin:role==='superadmin'};
const arrangements=[{id:1,slug:'aaben-bane-aften',name:'Åben Bane Aften',format:'weekly'},{id:2,slug:'nytaarsturnering',name:'Nytårsturnering',format:'new_year'}];
const event={id:100,date:'2026-12-31',registrationOpensAt:'2026-12-01T11:00:00Z',registrationClosesAt:'2026-12-30T11:00:00Z',registrationOverride:'open',planningInProgress:false,status:'draft',formatConfig:'',importedKampplan:''};
const published=new URLSearchParams(location.search).get('published')==='1';
const plan=[{A:'15:05',B:'15:40',C:'1',D:'Synthetic Member',E:'Partner One',F:'Opponent One',G:'Opponent Two'},{A:'15:45',B:'16:20',C:'1',D:'Other One',E:'Other Two',F:'Other Three',G:'Other Four'},{A:'16:25',B:'17:00',C:'1',D:'Synthetic Member',E:'Other One',F:'Partner One',G:'Opponent One'}];
const schedule=buildPlaySchedule(defaultCourtOrder,defaultPlayTimes);
window.actions=[];
function state(slug){const tournament=slug==='nytaarsturnering';const signup=JSON.parse(sessionStorage.getItem('signup')??'null');
return {authenticated:true,user,event:{...event,id:tournament?200:100},arrangements,arrangement:arrangements[tournament?1:0],
...schedule,isOpen:true,canWithdraw:signup?.status==='active',signup:tournament?signup:{id:null,status:'not_registered',nHours:0,szPossible:[]},
tournamentConfig:{startTime:'15:00',firstStart:'15:05',endTime:'17:00',roundCount:3,matchMinutes:35,intervalMinutes:5,courts:[1,2]},rounds:[{startTime:'15:05',endTime:'15:40'},{startTime:'15:45',endTime:'16:20'},{startTime:'16:25',endTime:'17:00'}],
roster:signup?[{...signup,id:1,playerId:1,name:user.name}]:[],players:role==='player'?[]:[user],
optimizerWeights:algorithmWeightDefaults,optimizerDefaults:algorithmWeightDefaults,optimizerDescriptions:optimizerHelp,optimizerPriorities:defaultOptimizerPriorities,optimizerResources:{cpu:4,seconds:600},forbiddenMemberPairs:[],
registrationDefaults:{openDays:2,openTime:'06:00',closeDays:1,closeTime:'12:00'},
calendarDates:[],signups:[],signupHistory:[],importedMatches:[],matches:[],adminMatches:[],registeredMembers:tournament&&signup?.status==='active'?[{id:2,name:'Z Synthetic'},{id:1,name:user.name}]:[],requests:[],waitlist:[],names:[],planContacts:[],replacements:[],
...(tournament&&published?{event:{...event,id:200,status:'published',registrationOverride:'closed'},isOpen:false,canWithdraw:false,allocatedMatches:2,importedMatches:plan,ownMatches:[plan[0],plan[2]]}:{})};}
window.fetch=async(url,options={})=>{const target=new URL(String(url),location.origin);
if(target.pathname==='/api/privacy')return Response.json({needsAcknowledgement:false,newsletter:{status:'never'}});
if(target.pathname==='/api/admin/privacy')return Response.json({members:[],counts:{}});
if(target.pathname==='/api/optimizer/jobs')return Response.json({job:null});
if(target.pathname!=='/api/app')throw Error('Unexpected mocked API: '+target.pathname);
if(options.body){const body=JSON.parse(options.body);window.actions.push(body);
if(body.action==='simple_signup')sessionStorage.setItem('signup',JSON.stringify({id:1,status:body.participating?'active':'cancelled',signupOrder:body.participating?1:null}));}
return Response.json(state(target.searchParams.get('arrangement')));};
createRoot(document.getElementById('root')).render(<OpenBaneApp/>);
`;
const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:source},bundle:true,write:false,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"development"'},alias:{'@':process.cwd()}});
const cssCompiler=await compile(readFileSync('app/globals.css','utf8'),{base:resolve('app'),onDependency:()=>{}});
const candidates=[...new Set((source+readFileSync('app/open-bane-app.tsx','utf8')+readFileSync('app/tournament-workspace.tsx','utf8')+readFileSync('components/ui/tabs.tsx','utf8')+readFileSync('components/ui/button.tsx','utf8')).split(/[\s"'\x60<>]+/))];
const css=cssCompiler.build(candidates);
const server=createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles[0].contents);}
  else if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');res.end(css);}
  else if(req.url?.startsWith('/brand/')&&resolve('public'+req.url).startsWith(resolve('public/brand'))&&existsSync(resolve('public'+req.url))){res.setHeader('Content-Type','image/png');res.end(readFileSync(resolve('public'+req.url)));}
  else if(req.url==='/favicon.ico'){res.writeHead(204);res.end();}
  else{res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser,socket;
try {
  browser=spawn(edge,['--headless','--disable-gpu','--no-first-run','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  const wsURL=await new Promise((ok,fail)=>{
    let output='';const timer=setTimeout(()=>fail(Error('Edge startup timeout')),20000);
    browser.once('error',error=>{clearTimeout(timer);fail(error);});
    browser.stderr.on('data',chunk=>{output+=chunk;const found=output.match(/DevTools listening on (ws:\/\/\S+)/);if(found){clearTimeout(timer);ok(found[1]);}});
  });
  socket=new WebSocket(wsURL);await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  let sequence=0;const pending=new Map(),errors=[];
  socket.onmessage=({data})=>{const reply=JSON.parse(data),waiter=pending.get(reply.id);if(waiter){pending.delete(reply.id);if(reply.error)waiter.reject(Error(JSON.stringify(reply.error)));else waiter.resolve(reply.result);}if(reply.method==='Runtime.exceptionThrown')errors.push(reply.params.exceptionDetails.text);};
  const call=(method,params={},sessionId)=>new Promise((resolveCall,reject)=>{const id=++sequence;pending.set(id,{resolve:resolveCall,reject});socket.send(JSON.stringify({id,method,params,sessionId}));});
  const {targetId}=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const page=(method,params)=>call(method,params,sessionId);
  await page('Runtime.enable');
  const evaluate=async expression=>{const result=await page('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  const until=async expression=>{for(let i=0;i<150;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,50));}throw Error('Timeout: '+expression);};
  const click=async text=>{await evaluate(`(()=>{const b=[...document.querySelectorAll('button,a')].find(e=>e.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing button');b.focus();b.click();})()`);};
  const origin=`http://127.0.0.1:${server.address().port}`;
  const navigate=async path=>{await page('Page.navigate',{url:origin+path});await until(`!!document.querySelector('.member-header')`);};
  const noOverflow=async()=>{
    const overflow=await evaluate('document.documentElement.scrollWidth>innerWidth');
    if(overflow){await screenshot('overflow');console.log(await evaluate(`({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,elements:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>({tag:e.tagName,class:e.className,text:e.textContent.slice(0,70)}))})`));}
    assert.equal(overflow,false,'no horizontal overflow');
    const headerFits=await evaluate(`(()=>{const title=document.querySelector('.member-brand p').getBoundingClientRect(),actions=document.querySelector('.member-header-actions').getBoundingClientRect();return title.right<=actions.left;})()`);
    assert.equal(headerFits,true,'arrangement name does not overlap account controls');
  };
  const screenshot=async name=>writeFileSync(join(artifacts,name+'.png'),Buffer.from((await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  await page('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await navigate('/?arrangement=nytaarsturnering&role=player');
  assert.equal(await evaluate(`document.querySelector('.member-brand p').textContent`),'Nytårsturnering');
  assert.equal(await evaluate(`!!document.querySelector('input[name=nHours],input[name=nPossible]')`),false);
  await click('Tilmeld mig');await until(`document.body.innerText.includes('Du er tilmeldt.')`);
  const action=await evaluate('window.actions.at(-1)');assert.equal(action.eventId,200);assert.equal(action.participating,true);assert.equal(action.nHours,undefined);
  await until(`document.querySelector('.signup-members summary')?.textContent.includes('Se tilmeldte (2)')`);
  await evaluate(`document.querySelector('.signup-members summary').click()`);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.signup-members li')].map(e=>e.textContent)`),['Synthetic Member','Z Synthetic']);
  assert.equal(await evaluate(`document.querySelector('.signup-members').getBoundingClientRect().top>[...document.querySelectorAll('button')].find(e=>e.textContent==='Meld afbud').getBoundingClientRect().bottom`),true);
  await click('Meld afbud');await until(`document.body.innerText.includes('Du er ikke tilmeldt.')`);
  await until(`document.querySelector('.signup-members summary')?.textContent.includes('Se tilmeldte (0)')`);
  await noOverflow();await screenshot('member-desktop');
  await click('Åben Bane Aften');await until(`document.querySelector('.member-brand p')?.textContent==='Åben Bane Aften'`);
  await click('Event');await click('Åbn Nytårsturnering');await until(`document.querySelector('.member-brand p')?.textContent==='Nytårsturnering'`);
  await page('Page.reload');await until(`document.querySelector('.member-brand p')?.textContent==='Nytårsturnering'`);
  for(const role of ['player','admin','superadmin']){
    await page('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await navigate('/?arrangement=nytaarsturnering&role='+role);
    await noOverflow();await screenshot(role+'-mobile');
    if(role!=='player'){
      await click('Admin');await click('Kampplan Admin');await until(`document.body.innerText.includes('Kun double.')`);
      await noOverflow();await screenshot(role+'-optimizer-mobile');
      await click('Admin');await click('Opsætning');await until(`!!document.querySelector('input[name=courts]')`);
      assert.equal(await evaluate(`document.querySelector('input[name=startTime]').value`),'15:00');
      const setField=async(name,value)=>{
        await evaluate(`(()=>{const input=document.querySelector('input[name=${name}]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(String(value))});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      };
      await setField('matchMinutes',20);await setField('intervalMinutes',10);await setField('roundCount',4);
      await until(`document.body.innerText.includes('16:40–17:00')`);
      assert.equal(await evaluate(`document.querySelector('input[name=roundCount]').value`),'4');
      await setField('endTime','16:59');
      await until(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Gem turnerings'))?.disabled`);
      await setField('endTime','17:00');
      await until(`![...document.querySelectorAll('button')].find(b=>b.textContent.includes('Gem turnerings'))?.disabled`);
      assert.equal(await evaluate(`(()=>{const form=document.querySelector('input[name=startTime]').closest('form');const panel=form.closest('[role=tabpanel]');const tabs=panel.parentElement.querySelector('[role=tablist]');return tabs.getBoundingClientRect().bottom<=form.getBoundingClientRect().top;})()`),true,'wrapped Admin tabs must not overlap the setup form');
      await noOverflow();await screenshot(role+'-setup-mobile');
    }
    if(role==='superadmin'){
      await click('SuperAdmin');await until(`document.body.innerText.includes('Optimerings-faktorer')`);
      assert.ok(await evaluate(`document.body.innerText.includes('fælles for alle arrangementer')`));
      await noOverflow();await screenshot('superadmin-settings-mobile');
    }
  }
  await page('Emulation.setDeviceMetricsOverride',{width:320,height:740,deviceScaleFactor:1,mobile:true});
  await navigate('/?arrangement=nytaarsturnering&role=admin');await noOverflow();await screenshot('admin-320px');
  await navigate('/?arrangement=nytaarsturnering&role=player&published=1&view=plan&mine=1');
  await until(`document.body.innerText.includes('Alle deltagere får 2 kampe.')`);
  assert.equal(await evaluate(`document.querySelector('input[type=checkbox]').checked`),true);
  assert.equal(await evaluate(`document.body.innerText.includes('Other Three')`),false);
  await evaluate(`document.querySelector('input[type=checkbox]').click()`);
  await until(`document.body.innerText.includes('Other Three')`);
  await screenshot('published-plan-mobile');
  assert.deepEqual(errors,[]);
  console.log('PASS: member join/withdraw, URL switching/reload, Admin setup/calculation, SuperAdmin settings and published own/all plans at 1440px/390px/320px. Synthetic responses only.');
} finally {
  socket?.close();browser?.kill();server.closeAllConnections();await new Promise(r=>server.close(r));
}
