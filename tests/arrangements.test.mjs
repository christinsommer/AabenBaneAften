import assert from 'node:assert/strict';
import test from 'node:test';
import {arrangementSelection,arrangementHref,tournamentRoundTimes,simpleRegistrationInput,canWithdrawSimpleRegistration} from '../lib/arrangements.ts';

test('arrangement selection preserves explicit context and rejects ambiguous play-day IDs',()=>{
  assert.deepEqual(arrangementSelection(new URLSearchParams()),{slug:'aaben-bane-aften'});
  assert.deepEqual(arrangementSelection(new URLSearchParams('arrangement=nytaarsturnering&eventId=42')),{slug:'nytaarsturnering',eventId:42});
  for (const value of ['','0','-1','1.5','01','1e2','NaN','9007199254740992'])
    assert.throws(()=>arrangementSelection(new URLSearchParams({eventId:value})),/spilledag/);
  for (const value of ['','../admin','New Year','<script>'])
    assert.throws(()=>arrangementSelection(new URLSearchParams({arrangement:value})),/arrangement/);
  assert.throws(()=>arrangementSelection(new URLSearchParams('arrangement=nytaarsturnering&arrangement=aaben-bane-aften')),/ét arrangement/);
  assert.throws(()=>arrangementSelection(new URLSearchParams('eventId=1&eventId=2')),/én spilledag/);
  const first=new URL(arrangementHref('nytaarsturnering',42),'https://example.test');
  const second=new URL(arrangementHref('aaben-bane-aften',43),'https://example.test');
  assert.deepEqual(arrangementSelection(first.searchParams),{slug:'nytaarsturnering',eventId:42});
  assert.deepEqual(arrangementSelection(second.searchParams),{slug:'aaben-bane-aften',eventId:43});
  assert.equal(first.searchParams.get('eventId'),'42','another tab does not mutate prior context');
});

test('three tournament rounds fit the confirmed 15:05–17:00 window without a trailing playing interval',()=>{
  assert.deepEqual(tournamentRoundTimes('15:05'),[
    {startTime:'15:05',endTime:'15:40'},
    {startTime:'15:45',endTime:'16:20'},
    {startTime:'16:25',endTime:'17:00'},
  ]);
  for(const time of ['16.00','24:00','9:00','16:60','23:00'])assert.throws(()=>tournamentRoundTimes(time));
});

test('simple registration never accepts member preferences or an implicit match-count promise',()=>{
  assert.deepEqual(simpleRegistrationInput({participating:true}),{participating:true});
  assert.deepEqual(simpleRegistrationInput({participating:false}),{participating:false});
  for(const field of ['nHours','requestedHours','nPossible','szPossible','availability','requestedMatches'])
    assert.throws(()=>simpleRegistrationInput({participating:true,[field]:null}),/uden ønsker/);
  for(const participating of [undefined,null,0,1,'true'])assert.throws(()=>simpleRegistrationInput({participating}));
});

test('members may withdraw after the registration deadline until planning begins, never after publication',()=>{
  const draft={status:'draft',planningInProgress:false,registrationClosesAt:'2000-01-01'};
  assert.equal(canWithdrawSimpleRegistration(draft,{status:'active'}),true);
  assert.equal(canWithdrawSimpleRegistration(draft,{status:'waitlist'}),true);
  assert.equal(canWithdrawSimpleRegistration({...draft,planningInProgress:true},{status:'active'}),false);
  assert.equal(canWithdrawSimpleRegistration({...draft,status:'published'},{status:'active'}),false);
  assert.equal(canWithdrawSimpleRegistration({...draft,status:'cancelled'},{status:'active'}),false);
  assert.equal(canWithdrawSimpleRegistration(draft,{status:'cancelled'}),false);
  assert.equal(canWithdrawSimpleRegistration(draft,null),false);
});
