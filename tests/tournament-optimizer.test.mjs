import assert from 'node:assert/strict';
import test from 'node:test';
import {algorithmWeightDefaults,validateProposal,proposalRows} from '../lib/optimizer.ts';
import {reviewPlan} from '../lib/plan-review.ts';
import {assertFormatResult} from '../lib/match-format.ts';
import {tournamentWorkbook} from '../lib/kampplan-export.js';
import {planEmail} from '../lib/plan-email.ts';
import {createMatchCalendar} from '../lib/match-calendar.ts';
import {tournamentConfig} from '../lib/tournament-format.ts';
import {tournamentRoundTimes} from '../lib/arrangements.ts';
const times=['15:05','15:45','16:25'];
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
  assert.throws(()=>validateProposal([game('15:05',[1],[2])],input(4)),/kun double/);
  assert.throws(()=>validateProposal(three,{...input(4),history:[{date:'2020-01-01',matches:[]}]}),/historik/);
  assert.throws(()=>validateProposal(three,{...input(4),slots:input(4).slots.slice(0,2)}),/runder/);
  const rows=proposalRows(three,new Map([1,2,3,4].map(id=>[id,`Synthetic ${id}`])),'new_year');
  assert.deepEqual(rows.map(row=>row.B),['15:40','16:20','17:00']);
  // The weekly validator still rejects the same half-hour player/court overlap.
  assert.throws(()=>validateProposal(three,{...input(4),format:undefined}),/overlap/);
});
test('tournament results require an explicit protocol and proof marker for the two-match fallback',()=>{
  assert.throws(()=>assertFormatResult(input(4),{}),/opdateres/);
  assert.throws(()=>assertFormatResult(input(4),{formatProtocol:1,allocatedMatches:3}),/opdateres/);
  assert.throws(()=>assertFormatResult(input(4),{formatProtocol:2,allocatedMatches:3}),/opdateres/);
  assert.throws(()=>assertFormatResult(input(4),{formatProtocol:3,allocatedMatches:2}),/dokumenterer/);
  assert.doesNotThrow(()=>assertFormatResult(input(4),{formatProtocol:3,allocatedMatches:3}));
  assert.doesNotThrow(()=>assertFormatResult(input(6),{formatProtocol:3,allocatedMatches:2,fallbackFromThreeInfeasible:true}));
  assert.doesNotThrow(()=>assertFormatResult({},{}));
});

test('35-minute rounds require a long enough window while legacy setup can still be displayed for repair',()=>{
  assert.doesNotThrow(()=>tournamentConfig({firstStart:'15:05',endTime:'17:00',courts:[1]}));
  const legacy={firstStart:'16:00',endTime:'17:30',courts:[1]};
  assert.throws(()=>tournamentConfig(legacy),/alle runder/);
  assert.deepEqual(tournamentConfig(legacy,{allowShortWindow:true}),{...legacy,startTime:'15:55',roundCount:3,matchMinutes:35,intervalMinutes:5});
});

test('tournament export, email and calendar retain arrangement identity and 35-minute durations',()=>{
  const rows=proposalRows(three,new Map([1,2,3,4].map(id=>[id,`Synthetic ${id}`])),'new_year');
  const workbook=tournamentWorkbook(rows,'2026-12-31','Nytårsturnering',[{name:'Synthetic 1',assigned:3}]);
  const sheet=workbook.Sheets.KampPlan;
  assert.match(sheet.A1.v,/Nytårsturnering/);
  assert.equal(Math.round((sheet.B5.v-sheet.A5.v)*1440),35);
  assert.match(sheet.B10.v,/kampe/);
  const mail=planEmail('synthetic@example.test','2026-12-31',{name:'Nytårsturnering',slug:'nytaarsturnering',eventId:100});
  assert.match(mail.subject,/Nytårsturnering/);
  const link=new URL(mail.text.match(/https:\/\/\S+/)[0]);
  assert.equal(link.searchParams.get('arrangement'),'nytaarsturnering');
  assert.equal(link.searchParams.get('eventId'),'100');assert.equal(link.searchParams.get('mine'),'1');
  const calendar=createMatchCalendar({date:'2026-12-31',startTime:'15:05',endTime:'15:40',court:1,players:['A','B','C','D'],arrangementName:'Nytårsturnering'});
  assert.match(calendar,/SUMMARY:Nytårsturnering/);assert.match(calendar,/DTSTART:20261231T140500Z/);assert.match(calendar,/DTEND:20261231T144000Z/);
  const weekly=createMatchCalendar({date:'2026-12-31',startTime:'15:05',court:1,players:['A','B','C','D']});
  assert.notEqual(calendar.match(/UID:.*/)[0],weekly.match(/UID:.*/)[0],'same-date arrangements do not overwrite each other in a calendar');
});

test('administrator timing drives every round and enforces the full window',()=>{
  const config=tournamentConfig({startTime:'15:00',endTime:'17:00',roundCount:4,matchMinutes:20,intervalMinutes:10,courts:[1]});
  assert.equal(config.firstStart,'15:10');
  const rounds=tournamentRoundTimes(config.firstStart,config);
  assert.deepEqual(rounds.map(r=>[r.startTime,r.endTime]),[['15:10','15:30'],['15:40','16:00'],['16:10','16:30'],['16:40','17:00']]);
  assert.throws(()=>tournamentConfig({...config,endTime:'16:59'}),/plads/);
  assert.equal(tournamentConfig({...config,endTime:'17:30'}).endTime,'17:30');
  for(const invalid of [{roundCount:1},{roundCount:33},{matchMinutes:0},{intervalMinutes:-1},{courts:Array.from({length:9},(_,i)=>i+1)}])assert.throws(()=>tournamentConfig({...config,...invalid}));
  const custom={...input(4),tournamentTiming:{roundCount:4,matchMinutes:20,intervalMinutes:10}};
  custom.slots=rounds.map(r=>({court:1,startTime:r.startTime}));
  custom.players=custom.players.map(p=>({...p,availability:rounds.map(r=>r.startTime)}));
  const plan=three.map((m,i)=>({...m,startTime:rounds[i].startTime}));
  assert.deepEqual(validateProposal(plan,custom),plan);
  assert.equal(reviewPlan(plan,custom).valid,true);
  const rows=proposalRows(plan,new Map([1,2,3,4].map(id=>[id,'Synthetic '+id])),'new_year',custom.tournamentTiming);
  assert.deepEqual(rows.map(r=>r.B),['15:30','16:00','16:30']);
  const sheet=tournamentWorkbook(rows,'2026-12-31','Synthetic',[],config).Sheets.KampPlan;
  assert.match(sheet.A2.v,/15:00.*17:00.*4 runder.*20 minutters spil.*10 minutters/);
  assert.equal(Math.round((sheet.B5.v-sheet.A5.v)*1440),20);
  assert.throws(()=>validateProposal(plan,{...custom,tournamentTiming:{...custom.tournamentTiming,intervalMinutes:5}}),/runder/);
  const short=tournamentConfig({...config,roundCount:2,intervalMinutes:0});
  assert.equal(short.firstStart,'15:00');
  assert.deepEqual(tournamentRoundTimes(short.firstStart,short).map(r=>r.startTime),['15:00','15:20']);
});
