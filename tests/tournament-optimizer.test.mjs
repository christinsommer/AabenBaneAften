import assert from 'node:assert/strict';
import test from 'node:test';
import {algorithmWeightDefaults,validateProposal,proposalRows} from '../lib/optimizer.ts';
import {reviewPlan} from '../lib/plan-review.ts';
import {assertFormatResult} from '../lib/match-format.ts';
import {tournamentWorkbook} from '../lib/kampplan-export.js';
import {planEmail} from '../lib/plan-email.ts';
import {createMatchCalendar} from '../lib/match-calendar.ts';
const times=['16:00','16:30','17:00'];
const input=(count)=>({format:'new_year',players:Array.from({length:count},(_,i)=>({id:i+1,memberNo:String(i+1),cr:5,gender:'M',age:40,availability:times,requestedHours:3,signupOrder:i+1,status:'active'})),slots:times.map(startTime=>({court:1,startTime})),history:[],locked:[],weights:algorithmWeightDefaults});
const game=(startTime,team1,team2)=>({court:1,startTime,team1,team2});
const three=[game(times[0],[1,2],[3,4]),game(times[1],[1,3],[2,4]),game(times[2],[1,4],[2,3])];
const two=[game(times[0],[1,2],[3,4]),game(times[1],[1,5],[2,6]),game(times[2],[3,5],[4,6])];
test('independent validator and manual review accept the selected tournament rules',()=>{
  assert.deepEqual(validateProposal(three,input(4)),three);
  assert.deepEqual(validateProposal(three,{...input(4),locked:[three[0]]}),three);
  assert.throws(()=>validateProposal(three,{...input(4),locked:[{...three[0],team1:[1,3],team2:[2,4]}]}),/låst/);
  assert.deepEqual(validateProposal(two,input(6)),two);
  assert.equal(reviewPlan(three,input(4)).valid,true);
  assert.equal(reviewPlan(two,input(6)).valid,true);
  assert.throws(()=>validateProposal(two.slice(0,2),input(6)),/præcis/);
  assert.throws(()=>validateProposal(two,{...input(6),equalMatchCount:3}),/præcis/);
  assert.throws(()=>validateProposal([game('16:00',[1],[2])],input(4)),/kun double/);
  assert.throws(()=>validateProposal(three,{...input(4),history:[{date:'2020-01-01',matches:[]}]}),/historik/);
  assert.throws(()=>validateProposal(three,{...input(4),slots:input(4).slots.slice(0,2)}),/tre runder/);
  const rows=proposalRows(three,new Map([1,2,3,4].map(id=>[id,`Synthetic ${id}`])),'new_year');
  assert.deepEqual(rows.map(row=>row.B),['16:25','16:55','17:25']);
  // The weekly validator still rejects the same half-hour player/court overlap.
  assert.throws(()=>validateProposal(three,{...input(4),format:undefined}),/overlap/);
});
test('tournament results require an explicit protocol and proof marker for the two-match fallback',()=>{
  assert.throws(()=>assertFormatResult(input(4),{}),/opdateres/);
  assert.throws(()=>assertFormatResult(input(4),{formatProtocol:1,allocatedMatches:2}),/dokumenterer/);
  assert.doesNotThrow(()=>assertFormatResult(input(4),{formatProtocol:1,allocatedMatches:3}));
  assert.doesNotThrow(()=>assertFormatResult(input(6),{formatProtocol:1,allocatedMatches:2,fallbackFromThreeInfeasible:true}));
  assert.doesNotThrow(()=>assertFormatResult({},{}));
});

test('tournament export, email and calendar retain arrangement identity and 25-minute durations',()=>{
  const rows=proposalRows(three,new Map([1,2,3,4].map(id=>[id,`Synthetic ${id}`])),'new_year');
  const workbook=tournamentWorkbook(rows,'2026-12-31','Nytårsturnering',[{name:'Synthetic 1',assigned:3}]);
  const sheet=workbook.Sheets.KampPlan;
  assert.match(sheet.A1.v,/Nytårsturnering/);
  assert.equal(Math.round((sheet.B5.v-sheet.A5.v)*1440),25);
  assert.match(sheet.B10.v,/kampe/);
  const mail=planEmail('synthetic@example.test','2026-12-31',{name:'Nytårsturnering',slug:'nytaarsturnering',eventId:100});
  assert.match(mail.subject,/Nytårsturnering/);
  const link=new URL(mail.text.match(/https:\/\/\S+/)[0]);
  assert.equal(link.searchParams.get('arrangement'),'nytaarsturnering');
  assert.equal(link.searchParams.get('eventId'),'100');assert.equal(link.searchParams.get('mine'),'1');
  const calendar=createMatchCalendar({date:'2026-12-31',startTime:'16:00',endTime:'16:25',court:1,players:['A','B','C','D'],arrangementName:'Nytårsturnering'});
  assert.match(calendar,/SUMMARY:Nytårsturnering/);assert.match(calendar,/DTSTART:20261231T150000Z/);assert.match(calendar,/DTEND:20261231T152500Z/);
  const weekly=createMatchCalendar({date:'2026-12-31',startTime:'16:00',court:1,players:['A','B','C','D']});
  assert.notEqual(calendar.match(/UID:.*/)[0],weekly.match(/UID:.*/)[0],'same-date arrangements do not overwrite each other in a calendar');
});
