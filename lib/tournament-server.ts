import {and,asc,eq,sql} from 'drizzle-orm';
import {getDb} from '../db';
import {arrangements,events,players,signups,matches,registrationDefaults} from '../db/schema';
import {loadOptimizerInput,optimizerRevisionSql} from './optimizer-server';
import {validateProposal} from './optimizer';
import {normalizeKampplanRows} from './kampplan-rows';
import {visiblePlanContact} from './contact-visibility';
import {tournamentTiming} from './match-format';
import {initialRegistrationDefaults,parseRegistrationDefaults} from './registration-defaults';
import {isSuperAdmin} from './superadmin';
import {canWithdrawSimpleRegistration,simpleRegistrationInput,tournamentRoundTimes} from './arrangements';
import {tournamentConfig} from './tournament-format';
import {registrationIsOpen,registrationSchedule,firstMatchInstant,planningMessage} from './registration';
import {validDate} from './calendar';
import {loadForbiddenPairs,loadOptimizerDefaults,loadEventOptimizerWeights,loadOptimizerPriorities,loadOptimizerResources,loadPlaySchedule} from './optimizer-defaults-server';
import {optimizerHelp} from './optimizer-settings';
import type {resolveArrangementContext} from './arrangement-context';

type Context = Awaited<ReturnType<typeof resolveArrangementContext>>;
type User = typeof players.$inferSelect;

export async function tournamentState(context:Context,user:User|null,profileUser:unknown) {
  const {arrangement,event}=context;
  const db=getDb();
  const catalog=await db.select().from(arrangements).orderBy(asc(arrangements.id));
  // Keep the setup form usable when an older playing window is too short.
  const config=event?.formatConfig ? tournamentConfig(JSON.parse(event.formatConfig),{allowShortWindow:true}) : null;
  const scheduleNeedsUpdate=!!config&&config.endTime<tournamentRoundTimes(config.firstStart,config).at(-1)!.endTime;
  const base={arrangement,arrangements:catalog,event:event?{...event,importedKampplan:''}:null,
    tournamentConfig:config,rounds:config?tournamentRoundTimes(config.firstStart,config):[],
    scheduleNeedsUpdate,isOpen:!!event && !!config && !scheduleNeedsUpdate && event.status==='draft' && registrationIsOpen(event),
    authenticated:!!user,user:profileUser};
  if(!user)return base;
  const registeredMembers=event?await db.select({id:players.id,name:players.name}).from(signups)
    .innerJoin(players,eq(players.id,signups.playerId))
    .where(and(eq(signups.eventId,event.id),eq(signups.status,'active'))).orderBy(asc(players.name)):[];
  const activeJob=event?await db.get(sql`SELECT id FROM optimizer_jobs WHERE event_id=${event.id} AND status IN ('queued','running') LIMIT 1`):undefined;
  const [signup]=event?await db.select().from(signups).where(and(eq(signups.eventId,event.id),eq(signups.playerId,user.id))).limit(1):[];
  // Only the member sees their own participation; the administrator sees the roster.
  const roster=user.role==='admin'&&event?await db.select({id:signups.id,playerId:signups.playerId,status:signups.status,signupOrder:signups.signupOrder,name:players.name})
    .from(signups).innerJoin(players,eq(players.id,signups.playerId)).where(eq(signups.eventId,event.id)).orderBy(asc(signups.signupOrder),asc(signups.id)):[];
  const members=user.role==='admin'?await db.select().from(players).where(sql`EXISTS(SELECT 1 FROM profile_privacy WHERE player_id=${players.id} AND closed_at IS NULL)`).orderBy(asc(players.name)):[];
  const safeMembers=members.map(member=>{
    const {pinHash,age,...safe}=member;void pinHash;void age;
    return {...safe,isSuperAdmin:isSuperAdmin(member)};
  });
  const raw=event?.importedKampplan?JSON.parse(event.importedKampplan):[];
  const showPlan=!!event&&(user.role==='admin'||event.status==='published');
  const rows=showPlan?normalizeKampplanRows(raw):[];
  const native=showPlan?await db.select().from(matches).where(eq(matches.eventId,event!.id)):[];
  const activeIds=showPlan?await db.select({id:signups.playerId}).from(signups).where(and(eq(signups.eventId,event!.id),eq(signups.status,'active'))):[];
  const plannedIds=[...new Set(native.flatMap(match=>JSON.parse(match.playerIds) as number[]))].sort((a,b)=>a-b);
  const currentSlots=config?tournamentRoundTimes(config.firstStart,config).flatMap(round=>config.courts.map(court=>`${court}/${round.startTime}`)).sort():[];
  const planOutdated=!!rows.length&&(scheduleNeedsUpdate||raw[0]?._optimizerFormatProtocol!==3||JSON.stringify(raw[0]?._optimizerTiming)!==JSON.stringify(config?tournamentTiming(config):null)||JSON.stringify(plannedIds)!==JSON.stringify(activeIds.map(row=>row.id).sort((a,b)=>a-b))||
    JSON.stringify(raw[0]?._optimizerSlots)!==JSON.stringify(currentSlots));
  const exposePlan=user.role==='admin'||!planOutdated;
  const ownKeys=new Set(native.filter(match=>(JSON.parse(match.playerIds) as number[]).includes(user.id)).map(match=>`${match.court}/${match.startTime}`));
  const contacts=showPlan?await db.select({id:players.id,name:players.name,email:players.email,phone:players.phone,phoneCountryCode:players.phoneCountryCode,emailVisible:players.emailVisible,phoneVisible:players.phoneVisible}).from(players):[];
  const planContacts=rows.flatMap(row=>{
    const match=native.find(match=>String(match.court)===String(row.C)&&match.startTime===row.A);
    return match?(JSON.parse(match.playerIds) as number[]).flatMap((id,index)=>{
      const person=contacts.find(member=>member.id===id);
      return person?[{...visiblePlanContact(person),name:row[['D','E','F','G'][index]]}]:[];
    }):[];
  });
  const superAdmin=isSuperAdmin(user);
  const [registrationSettings]=user.role==='admin'?await db.select().from(registrationDefaults).where(eq(registrationDefaults.id,1)).limit(1):[];
  return {...base,registeredMembers,signup:signup?{id:signup.id,status:signup.status,signupOrder:signup.signupOrder}:null,
    importedMatches:exposePlan?rows:[],ownMatches:exposePlan?rows.filter(row=>ownKeys.has(`${row.C}/${row.A}`)):[],planContacts:exposePlan?planContacts:[],planOutdated,optimizerRunning:!!activeJob,
    planRevision:showPlan?raw[0]?._optimizerRevision??null:null,
    allocatedMatches:showPlan?raw[0]?._optimizerAllocatedMatches??null:null,
    adminPlanScores:superAdmin?raw.map((row:{_optimizerScore?:number})=>row._optimizerScore??null):undefined,
    canWithdraw:!!event&&canWithdrawSimpleRegistration(event,signup??null),roster:roster.map(row=>({...row,assigned:native.filter(match=>(JSON.parse(match.playerIds) as number[]).includes(row.playerId)).length})),players:safeMembers,
    optimizerDescriptions:superAdmin?optimizerHelp:undefined,
    optimizerDefaults:superAdmin?await loadOptimizerDefaults():undefined,
    optimizerWeights:superAdmin&&event?await loadEventOptimizerWeights(event.id):undefined,
    optimizerPriorities:superAdmin?await loadOptimizerPriorities():undefined,
    optimizerResources:superAdmin?await loadOptimizerResources():undefined,
    forbiddenMemberPairs:superAdmin?await loadForbiddenPairs():undefined,
    registrationDefaults:user.role==='admin'?(registrationSettings?parseRegistrationDefaults(registrationSettings):initialRegistrationDefaults):undefined,
    ...(user.role==='admin'?await loadPlaySchedule():{}),
  };
}

function failure(message:string,status=400){return Response.json({error:message},{status});}

export async function tournamentAction(context:Context,user:User,body:Record<string,unknown>):Promise<Response|null> {
  const {event,arrangement}=context;
  const db=getDb();
  const admin=user.role==='admin';
  const noActiveJob=event?sql`NOT EXISTS(SELECT 1 FROM optimizer_jobs WHERE event_id=${event.id} AND status IN ('queued','running'))`:sql`1=1`;
  if(body.action==='configure_tournament') {
    if(!admin)return failure('Kun administratorer kan konfigurere turneringen.',403);
    if(body.eventId!== (event?.id??null))return failure('Spilledagen er ændret. Genindlæs siden.',409);
    const config=tournamentConfig(body.config);
    if(!validDate(body.date))
      return failure('Vælg en gyldig dato.');
    const schedule=registrationSchedule(body);
    if(schedule.registrationClosesAt>=firstMatchInstant(body.date,[config.startTime]))return failure('Tilmeldingen skal lukke før opvarmningen starter.');
    const values={date:body.date,...schedule,formatConfig:JSON.stringify(config),registrationScheduleCustom:true};
    if(!event) {
      // The migration's single-day trigger serializes concurrent creation.
      await db.insert(events).values({...values,arrangementId:arrangement.id,registrationOverride:'closed'});
    } else {
      if(event.status==='cancelled')return failure('Turneringen er aflyst.',409);
      if(event.planningInProgress||event.status==='published') {
        if(body.date!==event.date||schedule.registrationOpensAt!==event.registrationOpensAt||schedule.registrationClosesAt!==event.registrationClosesAt)
          return failure('Efter beregningsstart kan kun spilletider og baner ændres.',409);
      }
      const expected=body.expectedSetup as Record<string,unknown>|null|undefined;
      if(!expected||expected.date!==event.date||expected.formatConfig!==event.formatConfig||
        expected.registrationOpensAt!==event.registrationOpensAt||expected.registrationClosesAt!==event.registrationClosesAt)
        return failure('Opsætningen er ændret. Genindlæs siden.',409);
      const changed=await db.update(events).set(values).where(and(eq(events.id,event.id),eq(events.date,event.date),eq(events.formatConfig,event.formatConfig),eq(events.status,event.status),eq(events.planningInProgress,event.planningInProgress),noActiveJob,eq(events.archived,false),eq(events.registrationOpensAt,event.registrationOpensAt),eq(events.registrationClosesAt,event.registrationClosesAt))).returning({id:events.id});
      if(!changed.length)return failure('Opsætningen er ændret. Genindlæs siden.',409);
    }
    return null;
  }
  if(!event||body.eventId!==event.id)return failure('Vælg turneringens aktuelle spilledag.',409);
  if(body.action==='publish_tournament') {
    if(!admin)return failure('Kun administratorer kan offentliggøre kampplanen.',403);
    const metadata=event.importedKampplan?JSON.parse(event.importedKampplan)[0]:null;
    if(!metadata||body.planRevision!==metadata._optimizerRevision)return failure('Kampplanen er ændret. Genindlæs siden.',409);
    const loaded=await loadOptimizerInput(event.id,metadata._optimizerWeights,true,false,true);
    if(metadata._optimizerFormatProtocol!==3||JSON.stringify(metadata._optimizerTiming)!==JSON.stringify(loaded.input.tournamentTiming))
      return failure('Tidsopsætningen er ændret. Beregn en ny kampplan før offentliggørelse.',409);
    const target=metadata._optimizerAllocatedMatches;
    if(target!==2&&target!==3)return failure('Kampfordelingen mangler.',409);
    validateProposal(loaded.storedPlan,{...loaded.input,equalMatchCount:target},{manualEdit:true});
    const changed=await db.update(events).set({status:'published',publishedAt:new Date().toISOString(),planningInProgress:false})
      .where(and(eq(events.id,event.id),eq(events.status,'draft'),eq(events.importedKampplan,event.importedKampplan),
        sql`${optimizerRevisionSql(event.id)}=${loaded.revision}`,
        sql`NOT EXISTS(SELECT 1 FROM optimizer_jobs WHERE event_id=${event.id} AND status IN ('queued','running'))`)).returning({id:events.id});
    if(!changed.length)return failure('Data eller beregning er ændret. Genindlæs siden.',409);
    return null;
  }
  if(body.action==='set_tournament_registration') {
    if(!admin)return failure('Kun administratorer kan ændre tilmeldingsstatus.',403);
    if(!['auto','open','closed'].includes(String(body.mode)))return failure('Vælg en gyldig tilmeldingsstatus.');
    if(!event.formatConfig)return failure('Opsæt tider og baner først.',409);
    if(body.mode!=='closed')tournamentConfig(JSON.parse(event.formatConfig));
    const changed=await db.update(events).set({registrationOverride:body.mode as 'auto'|'open'|'closed'}).where(and(eq(events.id,event.id),eq(events.status,'draft'),eq(events.planningInProgress,false))).returning({id:events.id});
    if(!changed.length)return failure(planningMessage,409);
    return null;
  }
  if(body.action!=='simple_signup'&&body.action!=='admin_simple_signup')return failure('Denne handling er ikke tilgængelig for turneringen endnu.',409);
  const administrative=body.action==='admin_simple_signup';
  if(administrative&&!admin)return failure('Kun administratorer kan tilmelde andre medlemmer.',403);
  if(!administrative&&Object.hasOwn(body,'playerId'))return failure('Du kan kun ændre din egen tilmelding.',403);
  const playerId=administrative?body.playerId:user.id;
  if(typeof playerId!=='number'||!Number.isSafeInteger(playerId)||playerId<1)return failure('Vælg et medlem.');
  const {participating}=simpleRegistrationInput(body);
  const [member]=await db.select({id:players.id,suspendedEventId:players.suspendedEventId}).from(players).where(and(eq(players.id,playerId),sql`EXISTS(SELECT 1 FROM profile_privacy WHERE player_id=${players.id} AND closed_at IS NULL)`)).limit(1);
  if(!member)return failure('Medlemmet findes ikke.',404);
  if(participating&&member.suspendedEventId===event.id)return failure('Medlemmet kan ikke tilmeldes denne spilledag.',409);
  const [previous]=await db.select().from(signups).where(and(eq(signups.eventId,event.id),eq(signups.playerId,playerId))).limit(1);
  if(event.status==='cancelled'||!administrative&&(event.status!=='draft'||event.planningInProgress))return failure(planningMessage,409);
  if(!event.formatConfig)return failure('Turneringens opsætning mangler.',409);
  if(participating)tournamentConfig(JSON.parse(event.formatConfig));
  if(!administrative) {
    if(participating&&!registrationIsOpen(event))return failure('Tilmeldingen er lukket.');
    if(!participating&&!canWithdrawSimpleRegistration(event,previous??null))return failure('Din tilmelding kan ikke afmeldes.',409);
  }
  if(previous&&body.expectedStatus!==previous.status)return failure('Tilmeldingen er ændret. Genindlæs siden.',409);
  if((body.expectedSignupOrder??null)!==(previous?.signupOrder??null))return failure('Tilmeldingsrækkefølgen er ændret. Genindlæs siden.',409);
  if(!previous&&body.expectedStatus!==null)return failure('Tilmeldingen er ændret. Genindlæs siden.',409);
  // Guard lifecycle and registration window in the write itself, not just above.
  // This serializes against the trigger that locks a play day at job creation.
  const guard=sql`EXISTS(SELECT 1 FROM events WHERE id=${event.id} AND arrangement_id=${arrangement.id}
    AND status=${event.status} AND (${administrative?1:0}=1 OR (status='draft' AND planning_in_progress=0)) AND archived=0 AND format_config=${event.formatConfig}
    AND registration_override=${event.registrationOverride} AND registration_opens_at=${event.registrationOpensAt}
    AND registration_closes_at=${event.registrationClosesAt}
    AND (${administrative||!participating?1:0}=1 OR registration_override='open' OR
      (registration_override='auto' AND julianday('now') BETWEEN julianday(registration_opens_at) AND julianday(registration_closes_at))))
    AND ${noActiveJob}
    AND EXISTS(SELECT 1 FROM profile_privacy WHERE player_id=${playerId} AND closed_at IS NULL)
    AND EXISTS(SELECT 1 FROM players WHERE id=${playerId} AND (${participating?1:0}=0 OR suspended_event_id IS NULL OR suspended_event_id<>${event.id}))`;
  const status=participating?'active':'cancelled';
  if(previous) {
    const changed=await db.update(signups).set({status,requestedHours:null,availability:'[]',...(participating?{}:{signupOrder:null})})
      .where(and(eq(signups.id,previous.id),eq(signups.status,previous.status),sql`${signups.signupOrder} IS ${previous.signupOrder}`,guard)).returning({id:signups.id});
    if(!changed.length)return failure('Tilmeldingen eller turneringen er ændret. Genindlæs siden.',409);
  } else {
    if(!participating)return failure('Du er ikke tilmeldt.',409);
    const inserted=await db.all(sql`INSERT INTO signups(event_id,player_id,requested_hours,availability,status)
      SELECT ${event.id},${playerId},NULL,'[]','active' WHERE ${guard}
      ON CONFLICT(event_id,player_id) DO NOTHING RETURNING id`);
    if(!inserted.length)return failure('Tilmeldingen eller turneringen er ændret. Genindlæs siden.',409);
  }
  return null;
}
