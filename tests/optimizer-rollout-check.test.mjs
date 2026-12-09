import assert from 'node:assert/strict';
import test from 'node:test';
import {waitForOptimizerCheck} from '../scripts/optimizer-rollout-check.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

test('optimizer rollout check retries temporary failures and succeeds without deployment or data writes',async()=>{
  let time=0,calls=0,warnings=0;const delays=[];
  await waitForOptimizerCheck(async()=>{if(++calls<3)throw new Error('HTTP 500');},1,{
    now:()=>time,pause:async ms=>{delays.push(ms);time+=ms;},onRetry:()=>warnings++,
  });
  assert.equal(calls,3);assert.equal(warnings,2);assert.deepEqual(delays,[30000,30000]);
});

test('optimizer rollout check keeps the last error after a bounded wait',async()=>{
  let time=0,calls=0;const failure=new Error('Container health returned 500');
  await assert.rejects(waitForOptimizerCheck(async()=>{calls++;throw failure;},0.25,{
    now:()=>time,pause:async ms=>{assert.equal(ms,15000);time+=ms;},onRetry:()=>{},
  }),error=>error===failure);
  assert.equal(calls,2);
});

test('a healthy optimizer requires no retry delay',async()=>{
  let calls=0;
  await waitForOptimizerCheck(async()=>{calls++;},1,{pause:async()=>assert.fail('unexpected delay')});
  assert.equal(calls,1);
});

test('optimizer CLI reports HTTP failure as a controlled exit without credentials or an uncaught stack',()=>{
  const directory=mkdtempSync(join(tmpdir(),'optimizer-check-'));
  try {
    mkdirSync(join(directory,'.data/optimizer-production'),{recursive:true});
    const key='synthetic-key-for-optimizer-check-only';
    writeFileSync(join(directory,'.data/optimizer-production/key'),key);
    const mock=join(directory,'mock.mjs');
    writeFileSync(mock,`globalThis.fetch=async url=>String(url).endsWith('/jobs-health')?Response.json({jobProtocol:1}):new Response('temporary failure',{status:500});`);
    const result=spawnSync(process.execPath,['--import',pathToFileURL(mock).href,resolve('scripts/optimizer-cloudflare.mjs'),'check'],{cwd:directory,encoding:'utf8',windowsHide:true,timeout:10000});
    assert.equal(result.status,1,result.stderr);
    assert.match(result.stderr,/Container health returned 500/);
    assert.doesNotMatch(result.stderr,/triggerUncaughtException|UV_HANDLE_CLOSING/);
    assert.equal(result.stderr.includes(key),false);
  } finally {
    assert.equal(dirname(resolve(directory)),resolve(tmpdir()));
    assert.ok(directory.includes('optimizer-check-'));rmSync(directory,{recursive:true,force:true});
  }
});
