"use client";

import {useEffect,useState,type ReactNode,type FormEvent} from 'react';
import {arrangementHref} from '../lib/arrangements';
import type {TournamentConfig} from '../lib/tournament-format';
import {Button} from '../components/ui/button';
import {Input} from '../components/ui/input';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '../components/ui/tabs';
import {OptimizerPanel} from './optimizer-panel';
import {PlanEditor} from './plan-editor';
import {ImportedPlanTable} from './imported-plan';
import {EmailPlanButton} from './email-plan-button';
import type {PlanContact} from '../components/player-contact';

type Act=(body:Record<string,unknown>)=>Promise<boolean>;
type Signup={status:string;signupOrder:number|null};
type TournamentEvent={id:number;date:string;formatConfig:string;status:string;planningInProgress:boolean;registrationOverride:string;registrationOpensAt:string;registrationClosesAt:string};
export type TournamentView={
  arrangement:{name:string;slug:string};user:{id:number;role:string;isSuperAdmin?:boolean};event:TournamentEvent|null;
  importedMatches?:Record<string,unknown>[];ownMatches?:Record<string,unknown>[];planContacts?:PlanContact[];
  optimizerRunning?:boolean;planOutdated?:boolean;planRevision?:string|null;allocatedMatches?:number|null;adminPlanScores?:(number|null)[];
  tournamentConfig:TournamentConfig|null;rounds:{startTime:string;endTime:string}[];
  isOpen:boolean;canWithdraw:boolean;signup:Signup|null;
  roster:(Signup&{id:number;playerId:number;name:string;assigned?:number})[];
  players:{id:number;name:string;memberNo:string;email:string}[];
};

export function ArrangementNavigation({current}:{current:string}) {
  return <nav aria-label="Vælg arrangement" className="mx-auto flex max-w-7xl flex-wrap gap-2 px-4 py-3 text-sm">
    {[['aaben-bane-aften','Åben Bane Aften'],['nytaarsturnering','Nytårsturnering']].map(([slug,name])=>
      <a key={slug} href={arrangementHref(slug)} aria-current={current===slug?'page':undefined}
        className={`rounded-lg border px-3 py-2 ${current===slug?'bg-[#13375e] font-bold text-white':'bg-white text-[#13375e]'}`}>{name}</a>)}
  </nav>;
}

export function TournamentWorkspace({data,act,busy,error,header,members,settings,superadmin,privacy,newsletter,refresh}:{
  data:TournamentView;act:Act;busy:boolean;error:string;header:ReactNode;members:ReactNode;settings:ReactNode;superadmin:ReactNode;privacy:ReactNode;newsletter:ReactNode;refresh:()=>unknown;
}) {
  const registered=data.signup?.status==='active'||data.signup?.status==='waitlist';
  const admin=data.user.role==='admin';
  const event=data.event;
  useEffect(()=>{
    if(!data.optimizerRunning)return;
    const timer=window.setInterval(()=>void refresh(),5000);
    return ()=>window.clearInterval(timer);
  },[data.optimizerRunning,refresh]);
  const [onlyMine,setOnlyMine]=useState(typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('mine')==='1');
  const [editing,setEditing]=useState(false);
  const rows=data.importedMatches??[];
  const locked=!event||!!data.optimizerRunning||event.status==='cancelled';
  return <main className="member-app min-h-screen">
    {header}<ArrangementNavigation current="nytaarsturnering"/>
    <div className="member-shell mx-auto max-w-7xl space-y-4">
      <h1 className="text-2xl font-bold text-[#13375e]">{data.arrangement.name}</h1>
      {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      <Tabs defaultValue={typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('view')==='plan'?'plan':'signup'}>
        <TabsList className="member-tabs">
          <TabsTrigger value="signup">Tilmelding</TabsTrigger><TabsTrigger value="plan">Kampplan</TabsTrigger>
          <TabsTrigger value="rules" className="member-rules-tab">Forklaring og regler</TabsTrigger>
          {admin&&<TabsTrigger value="admin">Admin</TabsTrigger>}
          {data.user.isSuperAdmin&&<TabsTrigger value="superadmin">SuperAdmin</TabsTrigger>}
        </TabsList>
        <TabsContent value="signup" className="space-y-4 rounded-2xl bg-white p-5">
          <h2 className="text-xl font-bold">Tilmelding til {data.arrangement.name}</h2>
          {!event||!data.tournamentConfig?<p>Turneringens tilmelding er ikke klar endnu.</p>:<>
            <p>{new Date(`${event.date}T12:00:00`).toLocaleDateString('da-DK',{day:'numeric',month:'long',year:'numeric'})} kl. {data.tournamentConfig.firstStart}–{data.tournamentConfig.endTime}.</p>
            <p>Du tilmelder dig hele turneringen. Kampplanen tildeler dine spilletidspunkter.</p>
            <p>Tilmelding: <strong>{data.isOpen?'Åben':'Lukket'}</strong>. Frist: {dateLabel(event.registrationClosesAt)}.</p>
            <p role="status" className="font-semibold">{registered?'Du er tilmeldt.':'Du er ikke tilmeldt.'}</p>
            {event.planningInProgress&&<p>Planlægningen er startet. Du kan ikke længere melde afbud her.</p>}
            {registered?<Button disabled={busy||!data.canWithdraw} variant="outline" onClick={()=>act({action:'simple_signup',eventId:event.id,participating:false,expectedStatus:data.signup?.status??null,expectedSignupOrder:data.signup?.signupOrder??null})}>Meld afbud</Button>
              :<Button disabled={busy||!data.isOpen} onClick={()=>act({action:'simple_signup',eventId:event.id,participating:true,expectedStatus:data.signup?.status??null,expectedSignupOrder:data.signup?.signupOrder??null})}>Tilmeld mig</Button>}
          </>}
        </TabsContent>
        <TabsContent value="plan" className="space-y-3 rounded-2xl bg-white p-5">
          <h2 className="text-xl font-bold">Kampplan · {data.arrangement.name}</h2>
          {event?.status==='published'&&!data.planOutdated?<><p>Alle deltagere får {data.allocatedMatches} kampe.</p><label className="flex gap-2"><input type="checkbox" checked={onlyMine} onChange={e=>setOnlyMine(e.target.checked)}/>Vis kun mine kampe</label><ImportedPlanTable rows={onlyMine?data.ownMatches??[]:rows} contacts={data.planContacts} calendarDate={event.date} arrangementName={data.arrangement.name}/></>:<p>Kampplanen er ikke offentliggjort endnu.</p>}
          {!!data.rounds.length&&<ol className="list-inside list-decimal space-y-1">{data.rounds.map(round=><li key={round.startTime}>{round.startTime}–{round.endTime}</li>)}</ol>}
        </TabsContent>
        <TabsContent value="rules" className="space-y-3 rounded-2xl bg-white p-5">
          <h2 className="text-xl font-bold">Forklaring og regler · {data.arrangement.name}</h2>
          <p>Turneringen spilles på én dag med tre runder. Hver kamp varer 25 minutter, og der er fem minutter til skift mellem runderne.</p>
          <p>Du vælger ikke tider eller antal kampe ved tilmelding. Du kan melde afbud, indtil optimeringsberegningen starter, også efter tilmeldingsfristen.</p>
          <p>Der spilles kun double. Først forsøges tre kampe til alle; hvis det er umuligt, får alle præcis to. Er heller ikke to muligt, skal planen ændres, før der kan laves en kampplan. En pause over én runde er tilladt. Historik fra Åben Bane bruges ikke.</p>
        </TabsContent>
        {admin&&<TabsContent value="admin" className="space-y-4">
          <h2 className="text-xl font-bold">Admin · {data.arrangement.name}</h2>
          {data.planOutdated&&<p role="alert" className="rounded-xl bg-amber-50 p-4">Deltagere eller baner er ændret. Den tidligere kampplan er skjult for medlemmer. Ret eller genberegn planen, og offentliggør den igen.</p>}
          <Tabs defaultValue={event?'roster':'setup'}>
            <TabsList className="h-auto flex-wrap"><TabsTrigger value="roster">Tilmeldinger</TabsTrigger><TabsTrigger value="matches">Kampplan Admin</TabsTrigger><TabsTrigger value="setup">Opsætning</TabsTrigger><TabsTrigger value="members">Medlemmer</TabsTrigger><TabsTrigger value="settings">Fælles indstillinger</TabsTrigger><TabsTrigger value="privacy">Privatliv</TabsTrigger><TabsTrigger value="newsletter">Nyhedsmails</TabsTrigger></TabsList>
            <TabsContent value="roster" className="space-y-4 rounded-2xl bg-white p-5">
              <p>{data.roster.filter(row=>row.status==='active').length} tilmeldte. {locked?'Tilmeldingslisten kan ikke ændres nu.':''}</p>
              {event&&<AdminRegistration data={data} act={act} busy={busy||locked}/>}
              <ul className="space-y-2">{data.roster.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
                <span>{row.signupOrder?`${row.signupOrder}. `:''}{row.name} · {row.status==='cancelled'?'Afmeldt':'Tilmeldt'}</span>
                <Button variant="outline" disabled={busy||locked} onClick={()=>act({action:'admin_simple_signup',eventId:event!.id,playerId:row.playerId,participating:row.status==='cancelled',expectedStatus:row.status,expectedSignupOrder:row.signupOrder})}>{row.status==='cancelled'?'Tilmeld':'Afmeld'}</Button>
              </li>)}</ul>
              {!!rows.length&&<p>Den gemte plan fordeler {data.allocatedMatches} kampe til hver deltager.</p>}
            </TabsContent>
            <TabsContent value="matches" className="space-y-4">
              {event&&data.tournamentConfig?<>
                <OptimizerPanel key={event.id} event={event} rows={rows} wishes={[]} isOpen={data.isOpen} busy={busy||editing} refresh={refresh} format="new_year" arrangementName={data.arrangement.name} allocation={data.roster.filter(row=>row.status==='active').map(row=>({name:row.name,assigned:row.assigned??0}))}/>
                {!!rows.length&&<><PlanEditor format="new_year" event={event} rows={rows} scores={data.adminPlanScores} contacts={data.planContacts} busy={busy} isOpen={data.isOpen} refresh={refresh} onPendingChange={setEditing}/><Button disabled={busy||editing||!!data.optimizerRunning||event.status!=='draft'} onClick={()=>act({action:'publish_tournament',eventId:event.id,planRevision:data.planRevision})}>Offentliggør kampplan · {data.arrangement.name}</Button><EmailPlanButton eventId={event.id} date={event.date} arrangement={data.arrangement} disabled={busy||editing||!!data.optimizerRunning||!!data.planOutdated||event.status!=='published'} signups={data.roster.flatMap(row=>{const player=data.players.find(player=>player.id===row.playerId);return player?[{signup:{status:row.status},player:{email:player.email}}]:[];})}/></>}
              </>:<p className="rounded-xl bg-white p-5">Opsæt turneringens tider og baner først.</p>}
            </TabsContent>
            <TabsContent value="setup" className="space-y-4 rounded-2xl bg-white p-5">
              <TournamentSetup key={`${event?.id}:${event?.date}:${event?.formatConfig}:${event?.registrationOpensAt}:${event?.registrationClosesAt}`} data={data} act={act} busy={busy||!!data.optimizerRunning||event?.status==='cancelled'}/>
              {event&&<div className="space-y-2"><p>Tilmelding er {data.isOpen?'åben':'lukket'}. {event.registrationOverride==='auto'?'Følger tidsplanen.':'Manuelt styret.'}</p><div className="flex flex-wrap gap-2">{[['auto','Følg tidsplan'],['open','Åbn tilmelding'],['closed','Luk tilmelding']].map(([mode,label])=><Button key={mode} variant="outline" disabled={busy||locked||!!event.planningInProgress||event.status!=='draft'} onClick={()=>act({action:'set_tournament_registration',eventId:event.id,mode})}>{label}</Button>)}</div></div>}
            </TabsContent>
            <TabsContent value="members"><p className="mb-3">Medlemsprofiler og CR er fælles for alle arrangementer.</p>{members}</TabsContent>
            <TabsContent value="settings">{settings}</TabsContent><TabsContent value="privacy">{privacy}</TabsContent><TabsContent value="newsletter">{newsletter}</TabsContent>
          </Tabs>
        </TabsContent>}
        {data.user.isSuperAdmin&&<TabsContent value="superadmin"><p className="my-3">SuperAdmin · {data.arrangement.name}. Medlemsdata, standardfaktorer og prioriteringer er fælles for alle arrangementer.</p>{superadmin}</TabsContent>}
      </Tabs>
    </div>
  </main>;
}

function AdminRegistration({data,act,busy}:{data:TournamentView;act:Act;busy:boolean}) {
  const [selected,setSelected]=useState('');
  const row=data.roster.find(item=>item.playerId===Number(selected));
  return <form className="flex flex-wrap items-end gap-3" onSubmit={async e=>{
    e.preventDefault();
    if(await act({action:'admin_simple_signup',eventId:data.event!.id,playerId:Number(selected),participating:true,expectedStatus:row?.status??null,expectedSignupOrder:row?.signupOrder??null}))setSelected('');
  }}><label className="grid gap-1">Medlem<select required value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)} className="max-w-full rounded-lg border p-2"><option value="">Vælg medlem</option>{data.players.map(member=><option key={member.id} value={member.id}>{member.name} ({member.memberNo})</option>)}</select></label><Button disabled={busy||!selected||row?.status==='active'}>Tilmeld medlem</Button></form>;
}

function dateLabel(value:string){return new Date(value).toLocaleString('da-DK',{timeZone:'Europe/Copenhagen',dateStyle:'short',timeStyle:'short'});}
function localParts(value?:string) {
  if(!value)return {date:'',time:''};
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value));
  const get=(type:string)=>parts.find(part=>part.type===type)?.value;
  return {date:`${get('year')}-${get('month')}-${get('day')}`,time:`${get('hour')}:${get('minute')}`};
}

function TournamentSetup({data,act,busy}:{data:TournamentView;act:Act;busy:boolean}) {
  const event=data.event,config=data.tournamentConfig;
  const fixed=!!event&&(event.planningInProgress||event.status==='published');
  const opens=localParts(event?.registrationOpensAt),closes=localParts(event?.registrationClosesAt);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    await act({...Object.fromEntries(form),action:'configure_tournament',eventId:event?.id??null,
      expectedSetup:event?{date:event.date,formatConfig:event.formatConfig,registrationOpensAt:event.registrationOpensAt,registrationClosesAt:event.registrationClosesAt}:null,
      config:{firstStart:form.get('firstStart'),endTime:form.get('endTime'),courts:String(form.get('courts')).split(',').map(value=>Number(value.trim()))}});
  }
  return <form onSubmit={submit} className="space-y-4">
    <h3 className="text-lg font-bold">Opsætning · {data.arrangement.name}</h3>
    <p>Alle tider er dansk tid. Ny opsætning gemmes med lukket tilmelding; åbn den, når oplysningerne er klar.</p>
    {fixed&&<p>Planlægningen er startet. Du kan rette banerne, når ingen beregning kører.</p>}
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">Spilledato<Input readOnly={fixed} name="date" type="date" required defaultValue={event?.date??'2026-12-31'}/></label>
      <label className="grid gap-1">Baner (adskilt med komma)<Input name="courts" required placeholder="Fx 1, 2, 3" defaultValue={config?.courts.join(', ')??''}/></label>
      <label className="grid gap-1">Første runde<Input readOnly={fixed} name="firstStart" type="time" required defaultValue={config?.firstStart??'16:00'}/></label>
      <label className="grid gap-1">Arrangementet slutter<Input readOnly={fixed} name="endTime" type="time" required defaultValue={config?.endTime??'17:30'}/></label>
      <label className="grid gap-1">Tilmelding åbner – dato<Input readOnly={fixed} name="opensDate" type="date" required defaultValue={opens.date}/></label>
      <label className="grid gap-1">Tilmelding åbner – tidspunkt<Input readOnly={fixed} name="opensTime" type="time" required defaultValue={opens.time}/></label>
      <label className="grid gap-1">Tilmeldingsfrist – dato<Input readOnly={fixed} name="closesDate" type="date" required defaultValue={closes.date}/></label>
      <label className="grid gap-1">Tilmeldingsfrist – tidspunkt<Input readOnly={fixed} name="closesTime" type="time" required defaultValue={closes.time}/></label>
      <Button className="sm:col-span-2">Gem turneringsopsætning</Button>
    </fieldset>
  </form>;
}
