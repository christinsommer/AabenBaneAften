import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {join, resolve, delimiter} from 'node:path';
import assert from 'node:assert/strict';
import {algorithmWeightDefaults, scoreMatch, validateProposal} from '../lib/optimizer.ts';
import {assertFormatResult} from '../lib/match-format.ts';

async function main() {
const mode = process.argv[2];
if (!['deploy','check','connect'].includes(mode)) throw new Error('Use deploy, check or connect');
const config = 'optimizer-cloudflare/wrangler.jsonc';
const url = 'https://aabenbane-optimizer.aabenbaneaften.workers.dev';
const secretFile = '.data/optimizer-production/key';
const env = {...process.env, WRANGLER_SEND_METRICS:'false', CI:'1'};
if (process.platform === 'win32') {
  const candidates = [join(process.env.LOCALAPPDATA ?? '', 'Programs/DockerDesktop/resources/bin'), 'C:/Program Files/Docker/Docker/resources/bin'];
  const bin = candidates.find(path=>existsSync(join(path,'docker.exe')));
  if (bin) env.PATH = bin + delimiter + (env.PATH ?? env.Path ?? '');
  delete env.Path;
}
function wrangler(args, payload) {
  const result = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args], {
    env, input:payload, stdio:[payload ? 'pipe':'ignore','inherit','inherit'], windowsHide:true, timeout:900000,
  });
  if (result.error || result.status !== 0) throw new Error(`Wrangler failed: ${args[0]}`, {cause:result.error});
}
if (mode === 'deploy' && !existsSync(secretFile)) {
  mkdirSync(resolve('.data/optimizer-production'), {recursive:true});
  writeFileSync(secretFile, randomBytes(32).toString('hex'), {flag:'wx', mode:0o600});
}
if (!existsSync(secretFile)) throw new Error('Production key missing; deploy the optimizer first.');
const key = readFileSync(secretFile,'utf8').trim();
if (key.length < 32) throw new Error('Invalid production key');
if (mode === 'deploy') {
  wrangler(['deploy','--config',config]);
  wrangler(['secret','bulk','--config',config], JSON.stringify({OPTIMIZER_API_KEY:key}));
  console.log('Container deployed. Run check after Cloudflare finishes provisioning.');
} else {
  const headers = {authorization:`Bearer ${key}`, 'content-type':'application/json'};
  const jobsHealth = await fetch(`${url}/jobs-health`,{headers,signal:AbortSignal.timeout(15000)});
  assert.equal(jobsHealth.status,200,'Background job workflow must be deployed');
  assert.equal((await jobsHealth.json()).jobProtocol,1);
  const health = await fetch(`${url}/health`, {headers,signal:AbortSignal.timeout(660000)});
  assert.equal(health.status,200,`Container health returned ${health.status}`);
  assert.equal((await health.json()).scoringVersion,'optional-ages-v8');
  const match = {court:1,startTime:'18:00',team1:[1,2],team2:[3,4]};
  const input = {
    players:[2,5,3,4].map((cr,i)=>({id:i+1,memberNo:`smoke-${i+1}`,cr,gender:'M',age:40,availability:['18:00'],requestedHours:1,signupOrder:i+1,status:'active'})),
    slots:[{court:1,startTime:'18:00'}],history:[],locked:[match],weights:{...algorithmWeightDefaults,FactorDistanceSameTeamA:3},
  };
  const reply = await fetch(`${url}/solve`,{method:'POST',headers,body:JSON.stringify(input),signal:AbortSignal.timeout(660000)});
  assert.equal(reply.status,200,`Container solve returned ${reply.status}`);
  const result = await reply.json();
  validateProposal(result.matches,input);
  assert.equal(result.score,scoreMatch(match,input).score);
  assert.equal(result.score,35);
  const spouseInput = {...input, players: input.players.map((p,i) => ({...p,memberNo:String(i+1),cr:[1,5,3,3][i],
    ...(i === 0 ? {spouseNo:2,spouseMode:2} : {})}))};
  const spouseReply = await fetch(`${url}/solve`,{method:'POST',headers,body:JSON.stringify(spouseInput),signal:AbortSignal.timeout(660000)});
  assert.equal(spouseReply.status,200,`Container spouse check returned ${spouseReply.status}`);
  const spouseResult = await spouseReply.json();
  validateProposal(spouseResult.matches,spouseInput);
  assert.equal(spouseResult.score,scoreMatch(match,spouseInput).score);
  assert.equal(spouseResult.score,95);
  const repeatedInput = {...input,
    players: input.players.map((p,i)=>({...p,memberNo:String(i+1),cr:5,requestedHours:2,availability:['18:00','19:00']})),
    slots:[{court:1,startTime:'18:00'},{court:1,startTime:'19:00'}],
    locked:[match,{court:1,startTime:'19:00',team1:[1,3],team2:[2,4]}],
    weights:{...algorithmWeightDefaults,FactorOpponentThisWeek:7},
  };
  const repeatedReply = await fetch(`${url}/solve`,{method:'POST',headers,body:JSON.stringify(repeatedInput),signal:AbortSignal.timeout(660000)});
  assert.equal(repeatedReply.status,200,`Container repeated-opponent check returned ${repeatedReply.status}`);
  const repeatedResult = await repeatedReply.json();
  const repeatedPlan = validateProposal(repeatedResult.matches,repeatedInput);
  assert.equal(repeatedResult.score,176);
  assert.equal(repeatedResult.score,repeatedPlan.reduce((total,m)=>total+scoreMatch(m,repeatedInput,repeatedPlan).score,0));
  const starts=['15:10','15:40','16:10','16:40'];
  const tournamentInput={...input,format:'new_year',tournamentTiming:{roundCount:4,matchMinutes:20,intervalMinutes:10},players:input.players.map(p=>({...p,cr:5,requestedHours:3,availability:starts})),
    slots:starts.map(startTime=>({court:1,startTime})),locked:[],optimizerResources:{cpu:1,seconds:10}};
  const tournamentReply=await fetch(`${url}/solve`,{method:'POST',headers,body:JSON.stringify(tournamentInput),signal:AbortSignal.timeout(60000)});
  assert.equal(tournamentReply.status,200,`Container tournament check returned ${tournamentReply.status}`);
  const tournamentResult=await tournamentReply.json();
  assertFormatResult(tournamentInput,tournamentResult);
  assert.equal(tournamentResult.priorityProtocol,1);
  assert.equal(tournamentResult.allocatedMatches,3);
  const tournamentPlan=validateProposal(tournamentResult.matches,{...tournamentInput,equalMatchCount:3});
  assert.equal(tournamentResult.score,tournamentPlan.reduce((sum,m)=>sum+scoreMatch(m,tournamentInput,tournamentPlan).score,0));
  assert.equal((await fetch(`${url}/health`)).status,401);
  console.log('Production optimizer verified: authenticated Linux solver, CR factors, spouse constraints, score exception and configurable tournament timing format protocol 3; unauthorized access rejected. Synthetic input only. No database changes.');
  if (mode === 'connect') {
    wrangler(['secret','bulk','--config','wrangler.jsonc'],JSON.stringify({OPTIMIZER_URL:url,OPTIMIZER_API_KEY:key}));
    console.log('aabenbaneaften connected to the verified optimizer.');
  }
}
}

main().catch(error=>{console.error(error instanceof Error?error.message:'Optimizer command failed.');process.exitCode=1;});
