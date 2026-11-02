import test from 'node:test';
import assert from 'node:assert/strict';
import {courtScheduleDescription} from '../lib/play-schedule.ts';

test('rules sort courts into accurate ranges without changing priority',()=>{
  const order={whole:[4,3,2,1],half:[9,5,7,6]};
  const before=structuredClone(order);
  assert.equal(courtScheduleDescription(order,{whole:['19:00','18:00'],half:['23:30']}),
    'Bane 1–4: 18:00–19:00 og 19:00–20:00.\nBane 5–7 og 9: 23:30–00:30.');
  assert.deepEqual(order,before);
});
test('rules omit disabled groups and use configured times',()=>{
  assert.equal(courtScheduleDescription({whole:[],half:[12]},{whole:['18:00'],half:['17:30']}),'Bane 12: 17:30–18:30.');
  assert.equal(courtScheduleDescription({whole:[1],half:[]},{whole:[],half:['18:30']}),'Der er ingen aktive baner og spilletider.');
});
