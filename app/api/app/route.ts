import {parseOptimizerPriorities} from '../../../lib/optimizer-priorities';
import {loadOptimizerPriorities} from '../../../lib/optimizer-defaults-server';
import {optimizerHelp} from '../../../lib/optimizer-settings';
import {authRateLimit} from '../../../lib/auth-rate-limit';
import {parseForbiddenPairs} from '../../../lib/forbidden-pairs';
import {isSuperAdmin,superAdminPlayerId} from '../../../lib/superadmin';
import {PRIVACY_VERSION,CONSENT_VERSION} from '../../../lib/privacy-text';
import {registerWithPrivacy,activity,closed} from '../../../lib/privacy-service';
import {sameOrigin} from '../../../lib/privacy-request';
import {recordSecurityEvent} from '../../../lib/security-events';
import { and, asc, count, desc, eq, gt, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "../../../db";
import { optimizerDefaults, registrationDefaults, events, feedback, matches, matchRequests, pinResetTokens, players, sessions, signups, substitutions } from "../../../db/schema";
import { createSession, currentPlayer, destroySession, destroyAllSessions, hashPin, hashToken, verifyPin, verifyToken } from "../../../lib/auth";
import {beginMfa,finishMfa,trustedMfaVersion,mfaCredential,forgetTrustedDevices,verifyCurrentMfa,resetOtherAdminMfa,MfaError} from '../../../lib/admin-mfa';
import { ensureEvent } from "../../../lib/schedule";
import { defaultArrangementId,ArrangementContextError } from '../../../lib/arrangements';
import {resolveArrangementContext} from '../../../lib/arrangement-context';
import {tournamentAction,tournamentState} from '../../../lib/tournament-server';
import {arrangements} from '../../../db/schema';
import { sendEmail } from "../../../lib/email";
import { EmailDeliveryError } from '../../../lib/resend-delivery';
import { sendWelcomeEmail } from "../../../lib/welcome-email";
import { firstMatchInstant, waitlistIsOpen, registrationIsOpen, registrationSchedule, canEditSignup, planningMessage } from "../../../lib/registration";
import { spouseSettings } from '../../../lib/spouse-settings';
import {findSpouses,selectedSpouse,currentSpouse} from '../../../lib/member-spouse';
import { profileValues } from "../../../lib/profile";
import {initialRegistrationDefaults,parseRegistrationDefaults} from '../../../lib/registration-defaults';
import { calendarEvent, validDate } from "../../../lib/calendar";
import { signupInput, signupFields, noSignup } from "../../../lib/signup";
import { visiblePlanContact } from '../../../lib/contact-visibility';
import { replacementCandidates } from '../../../lib/replacement-candidates';
import { visibleMember } from "../../../lib/member-visibility";
import { initialCr } from '../../../lib/initial-cr';
import {birthYearOptions} from '../../../lib/birth-year';
import { levelScore } from '../../../lib/ranking';
import { buildSignupExportRows } from "../../../lib/export-signups";
import { normalizeKampplanRows } from "../../../lib/kampplan-rows";
import {parseAlgorithmWeights, scoreMatch} from '../../../lib/optimizer';
import {loadOptimizerInput} from '../../../lib/optimizer-server';

import {saveForbiddenPairs, loadForbiddenPairs, loadOptimizerDefaults, loadEventOptimizerWeights, loadPlaySchedule, loadOptimizerResources} from '../../../lib/optimizer-defaults-server';
import {parseOptimizerResources} from '../../../lib/optimizer-resources';
import {parseCourtOrder} from '../../../lib/court-order';
import {parsePlayTimes,buildPlaySchedule} from '../../../lib/play-schedule';

export const dynamic = "force-dynamic";

async function saveMemberProfile(request:Request, actor:typeof players.$inferSelect, target:typeof players.$inferSelect, values:Partial<typeof players.$inferInsert>, currentPin:unknown) {
  const db=getDb();
  const emailChanged=values.email!==undefined && values.email!==target.email.trim().toLowerCase();
  if(!emailChanged) {
    await db.update(players).set(values).where(eq(players.id,target.id));
    return null;
  }
  const limited=await authRateLimit(request,'login',actor.memberNo);
  if(limited)return limited;
  if(!await verifyPin(String(currentPin??''),actor.pinHash))return Response.json({error:'Bekræft ændringen af e-mail med din egen kode.'},{status:403});
  await db.batch([
    db.update(players).set(values).where(eq(players.id,target.id)),
    db.delete(sessions).where(eq(sessions.playerId,target.id)),
    db.delete(pinResetTokens).where(eq(pinResetTokens.playerId,target.id)),
  ]);
  // Fresh authentication rotates this device's session; other devices must log in again.
  if(target.id===actor.id)await createSession(actor.id,actor.role==='admin'?(await mfaCredential(actor.id))?.version:undefined);
  return null;
}

function parseImportedKampplan(raw: unknown) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeKampplanRows(parsed);
  } catch {
    return [];
  }
}

function resetLinkEmail(to: string, token: string) {
  const baseUrl = process.env.APP_URL || "https://aabenbaneaften.dk";
  const resetUrl = `${baseUrl}/?reset=${encodeURIComponent(token)}`;
  return {
    to,
    subject: "Nulstil din pinkode til Åben Bane Aften",
    text: `Hej\n\nDer blev anmodet om nulstilling af din pinkode til Åben Bane Aften.\nKlik på linket for at vælge en ny kode:\n\n${resetUrl}\n\nLinket er gyldigt i 60 minutter.\n\nHvis du ikke har anmodet om dette, kan du ignorere denne e-mail.`,
    html: `<p>Hej</p><p>Der blev anmodet om nulstilling af din pinkode til Åben Bane Aften.</p><p><a href="${resetUrl}">Klik her for at vælge en ny kode</a></p><p>Linket er gyldigt i 60 minutter.</p><p>Hvis du ikke har anmodet om dette, kan du ignorere denne e-mail.</p>`,
  };
}

async function eventFirstMatchAt(event: typeof events.$inferSelect) {
  const stored = await getDb().select({startTime:matches.startTime}).from(matches).where(eq(matches.eventId,event.id));
  const imported = parseImportedKampplan(event.importedKampplan);
  const starts = imported.length ? imported.map(row => String(row.A)) : stored.map(row => row.startTime);
  return firstMatchInstant(event.date, starts.length ? starts : (await loadPlaySchedule()).times);
}

async function loadRegistrationDefaults() {
  const [stored] = await getDb().select().from(registrationDefaults).where(eq(registrationDefaults.id,1)).limit(1);
  return stored ? parseRegistrationDefaults(stored) : initialRegistrationDefaults;
}

async function weeklyState(storedEvent: typeof events.$inferSelect | null) {
  const db = getDb(); const user = await currentPlayer();
  const profileUser=user?{...visibleMember(user),spouse:await currentSpouse(user.spouseNo)}:null;
  const event = storedEvent ? {...storedEvent, importedKampplan: user?.role === 'admin' || storedEvent.status === 'published' ? storedEvent.importedKampplan : ''} : null;
  const isOpen = event ? registrationIsOpen(event) : false;
  const importedMatches = event && (user?.role === 'admin' || event.status === 'published') ? parseImportedKampplan(event.importedKampplan) : [];
  const forbiddenMemberPairs = isSuperAdmin(user) ? await loadForbiddenPairs() : undefined;
  const defaultWeights = isSuperAdmin(user) ? await loadOptimizerDefaults() : undefined;
  const {courtOrder,playTimes,timeGroups,times,slots} = await loadPlaySchedule();
  let optimizerWeights = isSuperAdmin(user) && event ? await loadEventOptimizerWeights(event.id) : undefined;
  let adminPlanScores: (number | null)[] | undefined;
  if (isSuperAdmin(user) && importedMatches.length && event) {
    const raw = JSON.parse(event.importedKampplan);
    try { if (raw[0]?._optimizerWeights) optimizerWeights = parseAlgorithmWeights(raw[0]._optimizerWeights); } catch { /* Older plan metadata. */ }
    if (raw[0]?._optimizerWeights?.FactorOpponentThisWeek !== undefined && raw.length === importedMatches.length && raw.every((row: Record<string, unknown>) => Number.isSafeInteger(row._optimizerScore))) {
      adminPlanScores = raw.map((row: {_optimizerScore: number}) => row._optimizerScore);
    } else {
      adminPlanScores = importedMatches.map(() => null);
      try {
        const {input, names} = await loadOptimizerInput(event.id, optimizerWeights ?? {}, true);
        const resolveName = (name: string) => {
          const normalized = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('da-DK');
          const ids = [...names].filter(([, value]) => normalized(value) === normalized(name)).map(([id]) => id);
          if (ids.length !== 1 || !input.players.some(p => p.id === ids[0])) throw new Error('Ukendt spiller');
          return ids[0];
        };
        const resolvedPlan = importedMatches.map(row => {
          try { return {court: Number(row.C.replace(/\D/g, '')), startTime: row.A.replace('.', ':'),
            team1: [row.D, row.E].filter(Boolean).map(resolveName), team2: [row.F, row.G].filter(Boolean).map(resolveName)}; }
          catch { return null; }
        });
        const completePlan = resolvedPlan.filter(row => row !== null);
        adminPlanScores = resolvedPlan.map(row => {
          try { return row ? scoreMatch(row, input, completePlan).score : null; }
          catch { return null; }
        });
      } catch { /* Missing CR/history: show an unavailable score rather than a made-up number. */ }
    }
  }
  // Per-match scores and factors belong only in the administrator's view.
  if (event && !isSuperAdmin(user) && event.importedKampplan) event.importedKampplan = JSON.stringify(importedMatches);
  if (!user) return { authenticated: false, event, isOpen, times,timeGroups,slots,playTimes,courtOrder, importedMatches };
  const defaults = user.role === 'admin' ? await loadRegistrationDefaults() : undefined;
  const optimizerPriorities = isSuperAdmin(user) ? await loadOptimizerPriorities() : undefined;
  const optimizerResources = isSuperAdmin(user) ? await loadOptimizerResources() : undefined;
  const calendarDates = await db.select({id:events.id,date:events.date,status:events.status,isTest:events.isTest,testActive:events.testActive}).from(events).where(and(eq(events.arrangementId,defaultArrangementId),eq(events.archived,false))).orderBy(asc(events.date));
  const allPlayers = user.role === "admin" ? await db.select({id:players.id,memberNo:players.memberNo,name:players.name,firstName:players.firstName,lastName:players.lastName,email:players.email,phone:players.phone,phoneCountryCode:players.phoneCountryCode,emailVisible:players.emailVisible,phoneVisible:players.phoneVisible,christinRanking:players.christinRanking,crReviewedAt:players.crReviewedAt,spouseNo:players.spouseNo,spouseMode:players.spouseMode,createdAt:players.createdAt,birthYear:players.birthYear,gender:players.gender,selfLevel:players.selfLevel,adminLevel:players.adminLevel,role:players.role,suspendedEventId:players.suspendedEventId}).from(players).where(sql`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id = ${players.id} AND closed_at IS NULL)`).orderBy(asc(players.name)) : [];
  if (!event) return {authenticated:true,user:profileUser,event:null,isOpen:false,times,timeGroups,slots,playTimes,courtOrder,calendarDates,registeredMembers:[],importedMatches: [],players:allPlayers.map(p=>({...p,isSuperAdmin:isSuperAdmin(p)})),optimizerDescriptions:isSuperAdmin(user)?optimizerHelp:undefined,forbiddenMemberPairs,optimizerDefaults:defaultWeights,optimizerResources,optimizerPriorities,registrationDefaults:defaults};
  const registeredMembers = await db.select({id:players.id,name:players.name}).from(signups)
    .innerJoin(players,eq(players.id,signups.playerId))
    .where(and(eq(signups.eventId,event.id),eq(signups.status,'active'),gt(signups.requestedHours,0)))
    .orderBy(asc(players.name));
  const firstMatchAt = await eventFirstMatchAt(storedEvent!);
  const signup = (await db.select().from(signups).where(and(eq(signups.eventId,event.id),eq(signups.playerId,user.id))).limit(1))[0] ?? null;
  const eventMatches = user.role === "admin" || event.status === "published" ? await db.select().from(matches).where(eq(matches.eventId,event.id)).orderBy(asc(matches.startTime),asc(matches.court)) : [];
  const eventSignups = user.role === "admin" ? await db.select({signup:signups,player:{id:players.id,name:players.name,memberNo:players.memberNo,gender:players.gender,selfLevel:players.selfLevel,adminLevel:players.adminLevel}}).from(signups).innerJoin(players,eq(players.id,signups.playerId)).where(eq(signups.eventId,event.id)).orderBy(asc(signups.createdAt)) : [];
  const signupByPlayer = new Map(eventSignups.map(row=>[row.player.id,row.signup]));
  const memberSignups = allPlayers.map(player=>{
    const row=signupByPlayer.get(player.id);
    return {player,signup:row?{...row,...signupFields(row)}:noSignup(event.id,player.id)};
  }).sort((a,b)=>(a.signup.nHours > 0 ? a.signup.signupOrder ?? Infinity : Infinity) - (b.signup.nHours > 0 ? b.signup.signupOrder ?? Infinity : Infinity));
  const signupHistory = user.role === "admin" ? await db.select({
    signup:{id:signups.id,availability:signups.availability,requestedHours:signups.requestedHours,status:signups.status,createdAt:signups.createdAt,signupOrder:signups.signupOrder},
    player:{id:players.id,name:players.name,memberNo:players.memberNo,gender:players.gender,selfLevel:players.selfLevel,adminLevel:players.adminLevel,christinRanking:players.christinRanking},
    event:{id:events.id,date:events.date,status:events.status},
  }).from(signups).innerJoin(players,eq(players.id,signups.playerId)).innerJoin(events,eq(events.id,signups.eventId)).where(and(eq(events.arrangementId,event.arrangementId),ne(signups.eventId,event.id))).orderBy(desc(events.date),asc(signups.signupOrder),asc(signups.id)) : [];
  const waitlist = await db.select({
    id:players.id,
    name:players.name,
    email:sql<string>`CASE WHEN ${players.emailVisible} = 1 THEN ${players.email} ELSE '' END`,
    level:players.selfLevel,
    availability:signups.availability,
  }).from(signups).innerJoin(players,eq(players.id,signups.playerId)).where(and(eq(signups.eventId,event.id),eq(signups.status,"waitlist"))).orderBy(asc(signups.createdAt));
  const memberNames = await db.select({id:players.id,name:players.name,firstName:players.firstName}).from(players);
  const normalizeContactName = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('da-DK');
  const planNames = new Set(importedMatches.flatMap(row => ['D','E','F','G'].map(key => normalizeContactName(String(row[key] ?? '')))).filter(Boolean));
  const planIds = new Set<number>(eventMatches.flatMap(match => JSON.parse(match.playerIds)));
  const contactRows = user.role === 'admin' || event.status === 'published'
    ? await db.select({id:players.id,name:players.name,email:players.email,phone:players.phone,phoneCountryCode:players.phoneCountryCode,emailVisible:players.emailVisible,phoneVisible:players.phoneVisible}).from(players) : [];
  const planContacts = contactRows.filter(player => planIds.has(player.id) || planNames.has(normalizeContactName(player.name))).map(visiblePlanContact);
  const replacementSignups = event.status === 'published'
    ? await db.select({playerId:signups.playerId,status:signups.status,requestedHours:signups.requestedHours}).from(signups)
      .innerJoin(players,eq(players.id,signups.playerId))
      .where(and(eq(signups.eventId,event.id),sql`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id = ${players.id} AND closed_at IS NULL)`)) : [];
  const replacements = event.status === 'published'
    ? replacementCandidates(user.id, memberNames, replacementSignups, importedMatches, eventMatches).flatMap(candidate => {
      const person = contactRows.find(player => player.id === candidate.id);
      return person ? [{...candidate,contact:visiblePlanContact(person)}] : [];
    }) : [];
  const names = user.role === 'admin' ? memberNames : memberNames.filter(player => player.id === user.id || planIds.has(player.id) || planNames.has(normalizeContactName(player.name)));
  const namesById = new Map(memberNames.map(player => [player.id, player.name]));
  const substitutionRows = await db.select().from(substitutions).where(eq(substitutions.eventId,event.id)).orderBy(desc(substitutions.updatedAt));
  const substitutionsForUser = substitutionRows.filter((item)=>user.role==="admin"||item.outgoingPlayerId===user.id).map((item)=>({
    ...item,
    outgoingName:namesById.get(item.outgoingPlayerId)??"Ukendt spiller",
    replacementName:item.replacementPlayerId?namesById.get(item.replacementPlayerId)??"Ukendt spiller":null,
  }));
  const requestRows = await db.select({request:matchRequests,creatorName:players.name}).from(matchRequests).innerJoin(players,eq(players.id,matchRequests.creatorPlayerId)).where(eq(matchRequests.eventId,event.id));
  const requests = requestRows.filter(({request})=>request.creatorPlayerId===user.id||JSON.parse(request.invitedMemberNos).includes(user.memberNo)).map(({request,creatorName})=>({id:request.id,creatorName,status:request.status,isCreator:request.creatorPlayerId===user.id,isInvited:JSON.parse(request.invitedMemberNos).includes(user.memberNo),accepted:JSON.parse(request.acceptedPlayerIds).includes(user.id),acceptedCount:JSON.parse(request.acceptedPlayerIds).length}));
  return { authenticated:true,user:profileUser,event,isOpen,firstMatchAt,times,timeGroups,slots,playTimes,courtOrder,calendarDates,registeredMembers,importedMatches,optimizerWeights,adminPlanScores,signup:signup?{...signup,...signupFields(signup)}:noSignup(event.id,user.id),matches:event.status==="published"?eventMatches:[],adminMatches:user.role==="admin"?eventMatches:[],players:allPlayers.map(p=>({...p,isSuperAdmin:isSuperAdmin(p)})),signups:memberSignups,signupHistory:signupHistory.map(row=>({...row,signup:{...row.signup,...signupFields(row.signup)}})),waitlist,names,planContacts,replacements,requests,optimizerDescriptions:isSuperAdmin(user)?optimizerHelp:undefined,forbiddenMemberPairs,optimizerDefaults:defaultWeights,optimizerResources,optimizerPriorities,registrationDefaults:defaults,substitutions:substitutionsForUser };
}

async function readState(query = new URLSearchParams()) {
  const context=await resolveArrangementContext(query);
  if(context.arrangement.format==='new_year') {
    const user=await currentPlayer();
    const profile=user?{...visibleMember(user),spouse:await currentSpouse(user.spouseNo)}:null;
    return tournamentState(context,user,profile);
  }
  return {...await weeklyState(context.event),arrangement:context.arrangement,
    arrangements:await getDb().select().from(arrangements).orderBy(asc(arrangements.id))};
}

export async function GET(request?:Request){try{return Response.json(await readState(request?new URL(request.url).searchParams:undefined));}catch(error){return Response.json({error:error instanceof Error?error.message:"Appen kunne ikke indlæses"},{status:error instanceof ArrangementContextError?400:500});}}

// Account, club-member, and global optimizer controls retain their existing
// server authorization and are deliberately shared between arrangements.
const sharedActions=new Set(['logout_all','mfa_forget_devices','mfa_reset_admin','mfa_replace',
  'update_birth_year','lookup_spouse','set_admin','update_member','update_profile','delete_member',
  'send_test_email','set_forbidden_pairs','set_optimizer_priorities','set_optimizer_resources',
  'set_optimizer_defaults','set_event_optimizer_weights','set_court_order','set_play_times',
  'set_registration_defaults','approve_cr','set_cr']);

export async function POST(request:Request){
  if(!sameOrigin(request))return Response.json({error:"Ugyldigt kald."},{status:403});
  try{
    const query=new URL(request.url).searchParams;
    const state=()=>readState(query);
    const db=getDb(); const body=await request.json() as Record<string,any>; const action=String(body.action??"");
    // Disabled until the feedback workflow and its authorization rules are defined.
    if(action==='feedback')return Response.json({error:'Feedback er ikke tilgængelig endnu.'},{status:403,headers:{'Cache-Control':'no-store'}});
    if(action==='login'||action==='request_pin_reset'||action==='reset_pin') {
      const limited = await authRateLimit(request, action, String(body.memberNo??''));
      if(limited)return limited;
    }
    if(action==="request_pin_reset"){
      const memberNo=String(body.memberNo??"").trim();
      if(!memberNo)return Response.json({error:"Angiv dit medlemsnummer."},{status:400});
      const [player]=await db.select().from(players).where(eq(players.memberNo,memberNo)).limit(1);
      // Do not reveal whether a membership number exists.
      if(!player || await closed(player.id) || !player.email.trim())return Response.json({ok:true});
      const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
      const tokenHash=await hashToken(token);
      await db.insert(pinResetTokens).values({playerId:player.id,tokenHash,expiresAt:new Date(Date.now()+30*60*1000).toISOString()});
      // Use the configured public site, never an untrusted Host header.
      const link=`https://aabenbaneaften.dk/?reset=${token}`;
      try{
        await sendEmail({to:player.email,subject:"Vælg en ny PIN-kode til Åben Bane Aften",
          text:`Du har bedt om en ny PIN-kode. Åbn dette link for at vælge en ny kode: ${link}\nLinket kan bruges én gang og udløber om 30 minutter. Hvis du ikke har bedt om dette, kan du ignorere e-mailen.`,
          html:`<p>Du har bedt om en ny PIN-kode til Åben Bane Aften.</p><p><a href="${link}">Vælg en ny PIN-kode</a></p><p>Linket kan bruges én gang og udløber om 30 minutter. Hvis du ikke har bedt om dette, kan du ignorere e-mailen.</p>`});
      }catch(error){
        // A timeout or 5xx may happen after acceptance. Keep that link usable until expiry.
        if (!(error instanceof EmailDeliveryError && error.uncertain)) await db.delete(pinResetTokens).where(eq(pinResetTokens.tokenHash,tokenHash));
        return Response.json({error:"E-mailen kunne ikke sendes. Prøv igen senere eller kontakt aabenbaneaften@hik.dk"},{status:502});
      }
      return Response.json({ok:true});
    }else if(action==="reset_pin"){
      const token=String(body.token??""),pin=String(body.pin??"");
      if(!/^\d{4,8}$/.test(pin))return Response.json({error:"Vælg en PIN-kode på 4–8 cifre."},{status:400});
      if(pin!==String(body.confirmPin??""))return Response.json({error:"De to PIN-koder stemmer ikke overens."},{status:400});
      if(!/^[a-f0-9]{64}$/.test(token))return Response.json({error:"Reset-linket er ugyldigt eller udløbet. Bestil et nyt link."},{status:400});
      const tokenHash=await hashToken(token),pinHash=await hashPin(pin);
      const validToken=and(eq(pinResetTokens.tokenHash,tokenHash),gt(pinResetTokens.expiresAt,new Date().toISOString()));
      const owner=db.select({id:pinResetTokens.playerId}).from(pinResetTokens).where(validToken);
      // D1 executes the batch atomically: concurrent requests cannot reuse a link.
      const [changed]=await db.batch([
        db.update(players).set({pinHash}).where(sql`${players.id} in (${owner})`).returning({id:players.id}),
        db.delete(sessions).where(sql`${sessions.playerId} in (${owner})`),
        db.delete(pinResetTokens).where(sql`${pinResetTokens.playerId} in (${owner})`),
      ]);
      if(!changed.length)return Response.json({error:"Reset-linket er ugyldigt eller udløbet. Bestil et nyt link."},{status:400});
      return Response.json({ok:true});
    }else if(action==="register"){
      if(body.privacyRead!==true && body.privacyRead!=="on")return Response.json({error:"Kvittér for læst privatlivsinformation."},{status:400});
      if(body.privacyVersion!==PRIVACY_VERSION || ((body.newsletter===true || body.newsletter==="on") && body.consentVersion!==CONSENT_VERSION))return Response.json({error:"Informationen er opdateret. Genindlæs siden."},{status:409});
      const memberNo=String(body.memberNo??"").trim(),pin=String(body.pin??"");
      let profile;
      try { profile=profileValues(body); } catch(error) { return Response.json({error:error instanceof Error?error.message:"Kontrollér profilen."},{status:400}); }
      if(!["M","K"].includes(body.gender)||!/^\d{4,8}$/.test(pin))return Response.json({error:"Vælg køn og en kode på 4–8 cifre."},{status:400});
      const [existing]=await db.select({id:players.id}).from(players).where(eq(players.memberNo,memberNo)).limit(1);
      if(existing)return Response.json({error:"Medlemsnummeret er allerede oprettet. Vælg “Log ind” og brug din personlige kode."},{status:409});
      await registerWithPrivacy(db.insert(players).values({...profile,christinRanking:initialCr(profile.selfLevel),gender:body.gender,role:"player",pinHash:await hashPin(pin)}).toSQL(),memberNo,body.newsletter===true||body.newsletter==="on");
      const [created]=await db.select().from(players).where(eq(players.memberNo,memberNo)); await createSession(created.id);
      const warning = await sendWelcomeEmail(created.email, sendEmail);
      return NextResponse.json({...await state(), ...(warning ? {warning} : {})});
    }else if(action==='mfa_verify') {
      const result=await finishMfa(request,String(body.code??'').trim(),body.remember===true);
      if(result.limited)return result.limited;
      await createSession(result.playerId!,result.version);
      return Response.json({...await state(),recoveryCodes:result.recoveryCodes},{headers:{'Cache-Control':'no-store'}});
    }else if(action==="login"){
      const [player]=await db.select().from(players).where(eq(players.memberNo,String(body.memberNo??"").trim())).limit(1);
      if(!player||await closed(player.id)||!(await verifyPin(String(body.pin??""),player.pinHash))){await recordSecurityEvent('login_failed');return Response.json({error:"Medlemsnummer eller pinkode er forkert eller også mangler du at oprette din profil på aabenbaneaften.dk."},{status:401});}
      await destroySession();
      if(player.role==='admin') {
        const version=await trustedMfaVersion(player.id);
        if(!version)return Response.json(await beginMfa(player),{headers:{'Cache-Control':'no-store'}});
        await createSession(player.id,version);
      }else await createSession(player.id);
    }else if(action==="logout"){await destroySession();return Response.json({ok:true});}
    else{
      const user=await currentPlayer({touch:true}); if(!user)return Response.json({error:"Din session er udløbet. Log ind igen."},{status:401});
      const context=await resolveArrangementContext(query);
      if(context.arrangement.format==='new_year'&&!sharedActions.has(action)) {
        try {
          const denied=await tournamentAction(context,user,body);
          return denied??NextResponse.json(await state());
        } catch(error) {
          return Response.json({error:error instanceof Error?error.message:'Kontrollér turneringens oplysninger.'},{status:400});
        }
      }
      if(context.arrangement.format==='weekly'&&['configure_tournament','simple_signup','admin_simple_signup','set_tournament_registration'].includes(action))
        return Response.json({error:'Vælg turneringens arbejdsområde først.'},{status:409});
      if(context.arrangement.format==='weekly'&&query.has('eventId')&&!sharedActions.has(action)) {
        const current=await ensureEvent();
        if(!current||current.id!==context.event?.id)return Response.json({error:'Spillerunden er ændret. Genindlæs siden.'},{status:409});
      }
      if(action==='logout_all') {
        await destroyAllSessions(user.id);
        return Response.json({ok:true});
      }
      if(action==='mfa_forget_devices') {
        await forgetTrustedDevices(user.id);
        return Response.json({ok:true});
      }
      if(action==='mfa_reset_admin') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin kan nulstille en anden Admins 2FA.'},{status:403});
        if(!Number.isSafeInteger(body.playerId)||body.playerId<1||body.playerId===user.id)return Response.json({error:'Vælg en anden administrator.'},{status:400});
        if(body.identityConfirmed!==true)return Response.json({error:'Bekræft, at du har kontrolleret administratorens identitet.'},{status:400});
        const [target]=await db.select().from(players).where(eq(players.id,body.playerId)).limit(1);
        if(!target||target.role!=='admin'||await closed(target.id))return Response.json({error:'Vælg en aktiv administrator.'},{status:400});
        const limited=await authRateLimit(request,'login',user.memberNo);if(limited)return limited;
        if(!await verifyPin(String(body.currentPin??''),user.pinHash))return Response.json({error:'Din PIN-kode er forkert.'},{status:403});
        const denied=await resetOtherAdminMfa(request,user,target.id,String(body.code??'').trim());if(denied)return denied;
        return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
      }
      if(action==='mfa_replace') {
        if(user.role!=='admin')return Response.json({error:'Kun administratorer bruger 2FA.'},{status:403});
        const limited=await authRateLimit(request,'login',user.memberNo);if(limited)return limited;
        if(!await verifyPin(String(body.currentPin??''),user.pinHash))return Response.json({error:'Din PIN-kode er forkert.'},{status:403});
        const denied=await verifyCurrentMfa(request,user.id,String(body.code??'').trim());if(denied)return denied;
        const setup=await beginMfa(user,true);
        return Response.json(setup,{headers:{'Cache-Control':'no-store'}});
      }
      if(action==='update_birth_year') {
        const year=Number(body.birthYear);
        if(!/^\d{4}$/.test(String(body.birthYear))||!birthYearOptions().includes(year))return Response.json({error:'Vælg et gyldigt fødselsår.'},{status:400});
        await db.update(players).set({birthYear:year}).where(eq(players.id,user.id));
        return NextResponse.json(await state());
      }
      if(action==='lookup_spouse')return Response.json({members:await findSpouses(body.query,user.id)},{headers:{'Cache-Control':'no-store'}});
      if(action==='set_admin') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin kan ændre administratoradgang.'},{status:403});
        const limited=await authRateLimit(request,'login',user.memberNo);
        if(limited)return limited;
        if(!await verifyPin(String(body.adminPin??''),user.pinHash))return Response.json({error:'Bekræft ændringen med din egen kode.'},{status:403});
        if(typeof body.makeAdmin!=='boolean'||!Number.isSafeInteger(body.playerId)||body.playerId<1)return Response.json({error:'Ugyldig rolleændring.'},{status:400});
        const playerId=Number(body.playerId),makeAdmin=Boolean(body.makeAdmin);
        const [target]=await db.select({id:players.id,role:players.role}).from(players).where(eq(players.id,playerId)).limit(1);
        if(!target)return Response.json({error:"Spilleren findes ikke."},{status:404});
        if(target.id===superAdminPlayerId())return Response.json({error:"SuperAdmin-adgangen kan ikke ændres her."},{status:403});
        const [{value:adminCount}]=await db.select({value:count()}).from(players).where(eq(players.role,"admin"));
        if(makeAdmin&&target.role!=="admin"&&adminCount>=4)return Response.json({error:"Der kan højst være fire administratorer i alt."},{status:400});
        if(!makeAdmin&&playerId===user.id)return Response.json({error:"Du kan ikke fjerne din egen administratoradgang."},{status:400});
        if(!makeAdmin&&target.role==="admin"&&adminCount<=1)return Response.json({error:"Den sidste administrator kan ikke fjernes."},{status:400});
        await db.update(players).set({role:makeAdmin?"admin":"player"}).where(eq(players.id,playerId));
        if(target.role!==(makeAdmin?'admin':'player'))await recordSecurityEvent('role_changed',1,{actorId:user.id,targetId:playerId,newRole:makeAdmin?'admin':'player'});
        return NextResponse.json(await state());
      }
      if(action==='admin_update_signup') {
        if(user.role!=='admin')return Response.json({error:'Kun administratorer kan rette andres tilmeldinger.'},{status:403});
        if(!Number.isSafeInteger(body.eventId)||!Number.isSafeInteger(body.signupId)||body.signupId<1)return Response.json({error:'Ugyldig tilmelding.'},{status:400});
        const event=await ensureEvent();
        if(!event||event.id!==body.eventId)return Response.json({error:'Spillerunden er ændret. Genindlæs siden.'},{status:409});
        const [signup]=await db.select().from(signups).where(and(eq(signups.id,body.signupId),eq(signups.eventId,event.id))).limit(1);
        if(!signup)return Response.json({error:'Tilmeldingen findes ikke i denne runde.'},{status:404});
        if(signup.requestedHours===null)return Response.json({error:'Denne tilmelding har ingen timeønsker.'},{status:409});
        const expected=body.expected;
        if(!expected||expected.requestedHours!==signup.requestedHours||expected.availability!==signup.availability||expected.status!==signup.status)
          return Response.json({error:'Tilmeldingen er ændret, siden vinduet blev åbnet. Genindlæs siden og åbn den igen.'},{status:409});
        let input;
        try {
          input=signupInput(body,(await loadPlaySchedule()).times);
          if(input.nHours<1)throw new Error('Vælg 1–3 timer. Brug Status i listen til afbud.');
        } catch(error){return Response.json({error:error instanceof Error?error.message:'Kontrollér spilleønskerne.'},{status:400});}
        const updated=await db.update(signups).set({requestedHours:input.nHours,availability:JSON.stringify(input.szPossible)})
          .where(and(eq(signups.id,signup.id),eq(signups.eventId,event.id),eq(signups.requestedHours,signup.requestedHours),eq(signups.availability,signup.availability),eq(signups.status,signup.status),
            sql`EXISTS (SELECT 1 FROM events WHERE id=${event.id} AND status=${event.status})`)).returning({id:signups.id});
        if(!updated.length)return Response.json({error:'Tilmeldingen eller runden blev ændret. Genindlæs siden og prøv igen.'},{status:409});
        return NextResponse.json(await state());
      }
      if(action==="set_signup_status"){
        if(user.role!=="admin")return Response.json({error:"Kun administratorer kan ændre tilmeldingsstatus."},{status:403});
        if(!["active","waitlist","cancelled"].includes(body.status))return Response.json({error:"Vælg en gyldig status."},{status:400});
        const signupId=Number(body.signupId);
        if(!Number.isSafeInteger(signupId)||signupId<1)return Response.json({error:"Medlemmet skal først angive timer og mulige tider."},{status:400});
        const [signup]=await db.select().from(signups).where(and(eq(signups.id,signupId),
          sql`EXISTS (SELECT 1 FROM events WHERE id=${signups.eventId} AND arrangement_id=${defaultArrangementId})`)).limit(1);
        if(!signup)return Response.json({error:"Tilmeldingen findes ikke."},{status:404});
        if(body.status!=="cancelled" && (signup.requestedHours===null || signup.requestedHours<1 || JSON.parse(signup.availability).length<signup.requestedHours))return Response.json({error:"Medlemmet skal først angive timer og mulige tider."},{status:400});
        const changed=await db.update(signups).set({status:body.status}).where(and(eq(signups.id,signupId),
          body.status==='waitlist'?sql`EXISTS (SELECT 1 FROM events WHERE id=${signup.eventId} AND planning_in_progress=0)`:undefined)).returning({id:signups.id});
        if(!changed.length)return Response.json({error:planningMessage},{status:409});
        return NextResponse.json(await state());
      }
      if(action==="delete_member"&&user.role!=="admin")return Response.json({error:"Kun administratorer har adgang."},{status:403});
      if(action==="delete_member")return Response.json({error:"Brug Privatliv & inaktive profiler til kontrolleret sletning."},{status:409});
      if(action==="update_member"){
        if(user.role!=="admin")return Response.json({error:"Kun administratorer kan rette medlemmer."},{status:403});
        const [target]=await db.select().from(players).where(eq(players.id,Number(body.playerId))).limit(1);
        if(!target||await closed(target.id))return Response.json({error:"Medlemmet findes ikke eller er lukket."},{status:404});
        if(target.id===superAdminPlayerId()&&!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin kan ændre denne profil.'},{status:403});
        let profile;
        try{profile=profileValues({...body,memberNo:target.memberNo});}catch(error){return Response.json({error:error instanceof Error?error.message:"Kontrollér medlemsoplysningerne."},{status:400});}
        const cr=body.christinRanking;
        if(cr!==null&&(typeof cr!=="number"||!Number.isInteger(cr)||cr<1||cr>9))return Response.json({error:"CR skal være et heltal fra 1 til 9 eller ikke vurderet."},{status:400});


        let spouse;
        try { spouse = spouseSettings(body, target, target.memberNo, await db.select({memberNo:players.memberNo}).from(players)); }
        catch(error) { return Response.json({error:error instanceof Error ? error.message : 'Ugyldig partner.'},{status:400}); }
        const denied=await saveMemberProfile(request,user,target,{...profile,...spouse,christinRanking:cr,...(cr !== target.christinRanking ? {crReviewedAt:null} : {})},body.currentPin);
        if(denied)return denied;
        return NextResponse.json(await state());
      }
      if(action==="update_profile"){
        if(body.spouseMode!==undefined||body.spouseNo!==undefined)return Response.json({error:'Spillebetingelsen kan kun ændres under Admin.'},{status:403});
        let profile;
        try { profile=profileValues({...body,memberNo:user.memberNo,gender:body.gender===undefined?user.gender:body.gender}); } catch(error) { return Response.json({error:error instanceof Error?error.message:"Kontrollér profilen."},{status:400}); }
        let spouse={};
        if(body.spousePlayerId!==undefined) {
          try{spouse=await selectedSpouse(body.spousePlayerId,user);}catch(error){return Response.json({error:error instanceof Error?error.message:'Vælg en gyldig spiller.'},{status:400});}
        }
        const denied=await saveMemberProfile(request,user,user,{...profile,...spouse},body.currentPin);
        if(denied)return denied;
        return NextResponse.json(await state());
      }
      if(action==="send_test_email"){
          if(!isSuperAdmin(user))return Response.json({error:"Kun SuperAdmin kan sende testmail."},{status:403});
          const recipient=user.email.trim().toLowerCase();
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))return Response.json({error:"Indtast en gyldig e-mailadresse."},{status:400});
          await sendEmail({
            to:recipient,
            subject:"Test fra Åben Bane Aften",
            text:"Dette er en testmail fra Åben Bane Aften-appen. E-mailfunktionen virker.\n\nDette er ikke en officiel HIK-app, men et hjælpemiddel lavet af administratoren for Åben Bane Aften. Kommentarer kan sendes til aabenbaneaften@hik.dk.",
            html:"<div style=\"font-family:Arial,sans-serif;line-height:1.6;color:#17345c\"><h1 style=\"font-size:22px\">Test fra Åben Bane Aften</h1><p>Dette er en testmail fra Åben Bane Aften-appen.</p><p><strong>E-mailfunktionen virker.</strong></p><hr style=\"border:0;border-top:1px solid #d8e1ec;margin:24px 0\"><p style=\"font-size:13px;color:#5b677a\">Dette er ikke en officiel HIK-app, men et hjælpemiddel lavet af administratoren for Åben Bane Aften. Kommentarer kan sendes til <a href=\"mailto:aabenbaneaften@hik.dk\">aabenbaneaften@hik.dk</a>.</p></div>",
          });
          return NextResponse.json(await state());
      }
      if(action==='set_forbidden_pairs') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin har adgang.'},{status:403});
        let pairs;
        try { pairs = parseForbiddenPairs(body.pairs); }
        catch(error) {return Response.json({error:error instanceof Error?error.message:'Ugyldige spillerpar.'},{status:400});}
        const members = await db.select({memberNo:players.memberNo}).from(players);
        const existing = await loadForbiddenPairs();
        const known = new Set(members.map(p=>p.memberNo));
        const retained = new Set(existing.map(pair=>JSON.stringify(pair)));
        if(pairs.some(pair=>!retained.has(JSON.stringify(pair)) && pair.some(no=>!known.has(no))))
          return Response.json({error:'Vælg eksisterende medlemmer.'},{status:400});
        await saveForbiddenPairs(pairs);
        return NextResponse.json(await state());
      }
      if(action==='set_optimizer_priorities') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin har adgang.'},{status:403});
        let weights:string;
        try {weights=JSON.stringify({optimizerPriorities:parseOptimizerPriorities(body.optimizerPriorities)});}
        catch(error){return Response.json({error:error instanceof Error?error.message:'Kontrollér prioriteringen.'},{status:400});}
        await db.insert(optimizerDefaults).values({id:1,weights}).onConflictDoUpdate({target:optimizerDefaults.id,set:{weights:sql`json_patch(${optimizerDefaults.weights}, ${weights})`}});
        return NextResponse.json(await state());
      }
      if(action==='set_optimizer_resources') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin har adgang.'},{status:403});
        let weights:string;
        try {weights=JSON.stringify({optimizerResources:parseOptimizerResources(body.optimizerResources)});}
        catch(error){return Response.json({error:error instanceof Error?error.message:'Kontrollér CPU og tid.'},{status:400});}
        await db.insert(optimizerDefaults).values({id:1,weights}).onConflictDoUpdate({target:optimizerDefaults.id,set:{weights:sql`json_patch(${optimizerDefaults.weights}, ${weights})`}});
        return NextResponse.json(await state());
      }
      if(action==='set_optimizer_defaults') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin har adgang.'},{status:403});
        let weights: string;
        try { weights = JSON.stringify(parseAlgorithmWeights(body.weights)); }
        catch(error) { return Response.json({error:error instanceof Error ? error.message : 'Kontrollér faktorerne.'},{status:400}); }
        await db.insert(optimizerDefaults).values({id:1,weights}).onConflictDoUpdate({target:optimizerDefaults.id,set:{weights:sql`json_patch(${optimizerDefaults.weights}, ${weights})`}});
        return NextResponse.json(await state());
      }
      if(action==='set_event_optimizer_weights') {
        if(!isSuperAdmin(user))return Response.json({error:'Kun SuperAdmin har adgang.'},{status:403});
        const eventId=Number(body.eventId);
        if(!Number.isSafeInteger(eventId)||eventId<1)return Response.json({error:'Ugyldig spillerunde.'},{status:400});
        const [target]=await db.select({id:events.id}).from(events).where(and(eq(events.id,eventId),eq(events.arrangementId,context.arrangement.id))).limit(1);
        if(!target)return Response.json({error:'Spillerunden findes ikke.'},{status:404});
        let parsed;
        try {parsed=parseAlgorithmWeights(body.weights);}
        catch(error){return Response.json({error:error instanceof Error?error.message:'Kontrollér faktorerne.'},{status:400});}
        const path=`$.eventOptimizerWeights."${eventId}"`,weights=JSON.stringify(parsed);
        await db.insert(optimizerDefaults).values({id:1,weights:JSON.stringify({eventOptimizerWeights:{[eventId]:parsed}})}).onConflictDoUpdate({target:optimizerDefaults.id,set:{weights:sql`json_set(${optimizerDefaults.weights}, ${path}, json(${weights}))`}});
        return NextResponse.json(await state());
      }
      if(action==='set_court_order' || action==='set_play_times') {
        if(user.role!=='admin')return Response.json({error:'Kun administratorer har adgang.'},{status:403});
        let weights: string;
        try {
          const current=await loadPlaySchedule();
          const courtOrder=action==='set_court_order'?parseCourtOrder(body.courtOrder):current.courtOrder;
          const playTimes=action==='set_play_times'?parsePlayTimes(body.playTimes):current.playTimes;
          buildPlaySchedule(courtOrder,playTimes);
          weights=JSON.stringify(action==='set_court_order'?{courtOrder}:{playTimes});
        }
        catch(error){return Response.json({error:error instanceof Error?error.message:'Kontrollér banerækkefølgen.'},{status:400});}
        await db.insert(optimizerDefaults).values({id:1,weights}).onConflictDoUpdate({target:optimizerDefaults.id,set:{weights:sql`json_patch(${optimizerDefaults.weights}, ${weights})`}});
        return NextResponse.json(await state());
      }
      if(action==='set_registration_defaults') {
        if(user.role!=='admin')return Response.json({error:'Kun administratorer har adgang.'},{status:403});
        let defaults;
        try {defaults=parseRegistrationDefaults(body);} catch(error) {return Response.json({error:error instanceof Error?error.message:'Invalid settings'},{status:400});}
        await db.insert(registrationDefaults).values({id:1,...defaults}).onConflictDoUpdate({target:registrationDefaults.id,set:defaults});
        return NextResponse.json(await state());
      }
      if(action==="add_date"||action==="remove_date"){
        if(user.role!=="admin")return Response.json({error:"Kun administratorer kan ændre datolisten."},{status:403});
        if(action==="add_date"){
          if(!validDate(body.date))return Response.json({error:"Vælg en gyldig dato."},{status:400});
          const [existing]=await db.select().from(events).where(and(eq(events.arrangementId,defaultArrangementId),eq(events.date,body.date))).limit(1);
          if(existing&&!existing.archived)return Response.json({error:"Datoen findes allerede på listen."},{status:409});
          await db.insert(events).values({...calendarEvent(body.date, await loadRegistrationDefaults()),arrangementId:defaultArrangementId}).onConflictDoUpdate({target:[events.arrangementId,events.date],set:{archived:false}});
        }else{
          const [target]=await db.select().from(events).where(and(eq(events.id,Number(body.eventId)),eq(events.arrangementId,defaultArrangementId))).limit(1);
          if(!target||target.archived)return Response.json({error:"Datoen findes ikke på listen."},{status:404});
          if(target.testActive)return Response.json({error:"Afslut testfasen, før du fjerner testrunden."},{status:409});
          await db.update(events).set({archived:true}).where(eq(events.id,target.id));
        }
        return NextResponse.json(await state());
      }
      if(action==="approve_cr" || action==="set_cr"){
        if(user.role!=="admin")return Response.json({error:"Kun administratorer kan godkende CR."},{status:403});
        const cr=body.christinRanking;
        if((cr===null && action==="approve_cr") || (cr!==null && (typeof cr!=="number" || !Number.isInteger(cr) || cr<1 || cr>9)))return Response.json({error:"Vælg CR fra 1 til 9 for at godkende."},{status:400});
        const playerId=Number(body.playerId);
        if(!Number.isSafeInteger(playerId)||playerId<1)return Response.json({error:"Medlemmet findes ikke."},{status:404});
        const changed=await db.update(players).set({christinRanking:cr,crReviewedAt:action==="approve_cr"?new Date().toISOString():null}).where(and(eq(players.id,playerId),sql`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id = ${players.id} AND closed_at IS NULL)`)).returning({id:players.id});
        if(!changed.length)return Response.json({error:"Medlemmet findes ikke."},{status:404});
        return NextResponse.json(await state());
      }
      const event=await ensureEvent();
      if(!event)return Response.json({error:"Der er ingen kommende spilledage. En administrator skal tilføje en dato."},{status:409});
      if(action==="export_signups"){
        if(user.role !== "admin") return Response.json({error:"Kun administratorer kan eksportere tilmeldinger."},{status:403});
        const rows = await db.select({
          memberNo: players.memberNo,
          firstName: players.firstName,
          lastName: players.lastName,
          email: players.email,
          gender: players.gender,
          christinRanking: players.christinRanking,
          availability: signups.availability,
          requestedHours: signups.requestedHours,
        }).from(signups).innerJoin(players, eq(players.id, signups.playerId)).where(and(eq(signups.eventId, event.id), eq(signups.status, "active"))).orderBy(asc(players.name));

        const exportRows = buildSignupExportRows(rows.map((row) => ({
          memberNo: String(row.memberNo),
          firstName: String(row.firstName ?? ""),
          lastName: String(row.lastName ?? ""),
          gender: row.gender ?? null,
          christinRanking: row.christinRanking ?? null,
          availability: (() => {
            try { return JSON.parse(row.availability ?? "[]") as string[]; } catch { return []; }
          })(),
          requestedHours: Number(row.requestedHours ?? 0),
        })));

        const XLSX = await import("xlsx");
        const sheet = XLSX.utils.aoa_to_sheet(exportRows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, sheet, "Tilmeldinger");
        const mailRows = rows.map((row) => [
          [row.firstName, row.lastName].filter(Boolean).join(" ").trim(),
          row.email ?? "",
        ]);
        const mailSheet = XLSX.utils.aoa_to_sheet([
          ["Fornavn Efternavn", "E-mail", "Mailliste"],
          ...(mailRows.length ? mailRows : [["", ""]]),
        ]);
        mailSheet.C2 = {
          t: "s",
          // Excel requires the future-function prefix to recognize TEXTJOIN without adding @.
          f: '_xlfn.TEXTJOIN(",",TRUE,B2:B1000)',
          v: mailRows.slice(0, 999).map((row) => row[1]).filter(Boolean).join(","),
        };
        mailSheet["!cols"] = [{ wch: 32 }, { wch: 40 }, { wch: 60 }];
        XLSX.utils.book_append_sheet(workbook, mailSheet, "Mailliste");
        const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });

        return new Response(buffer, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": 'attachment; filename="AabenBane.xlsx"',
          },
        });
      }
      if(action==="remove_kampplan"){
        if(body.eventId !== undefined && Number(body.eventId) !== event.id)return Response.json({error:"Spillerunden er ændret. Genindlæs siden."},{status:409});
        if(user.role!=="admin")return Response.json({error:"Kun administratorer kan fjerne kampplanen."},{status:403});
        await db.batch([
          db.delete(feedback).where(sql`${feedback.matchId} IN (SELECT id FROM matches WHERE event_id = ${event.id})`),
          db.delete(substitutions).where(eq(substitutions.eventId,event.id)),
          db.delete(matches).where(eq(matches.eventId,event.id)),
          db.update(events).set({importedKampplan:"",status:"draft",publishedAt:null}).where(eq(events.id,event.id)),
        ]);
        return NextResponse.json(await state());
      }
      if(action==="import_kampplan"){
        if(user.role !== "admin") return Response.json({error:"Kun administratorer kan importere kampplanen."},{status:403});
        const schedule = Array.isArray(body.schedule) ? body.schedule : [];
        if(!schedule.length) return Response.json({error:"Der blev ikke fundet nogen kampe i Excel-arket."},{status:400});
        const cleaned = normalizeKampplanRows(schedule);
        if(!cleaned.length) return Response.json({error:"Kampplan-arket er tomt eller ikke læseligt."},{status:400});
        await db.batch([
          db.delete(feedback).where(sql`${feedback.matchId} IN (SELECT id FROM matches WHERE event_id = ${event.id})`),
          db.delete(substitutions).where(eq(substitutions.eventId,event.id)),
          db.delete(matches).where(eq(matches.eventId,event.id)),
          db.update(events).set({importedKampplan:JSON.stringify(cleaned),status:"draft",publishedAt:null}).where(eq(events.id,event.id)),
        ]);
        return NextResponse.json(await state());
      }
      if(action === "set_registration_schedule") {
        if(user.role !== "admin") return Response.json({error:"Kun administratorer kan ændre tidsplanen."},{status:403});
        if(Number(body.eventId) !== event.id) return Response.json({error:"Spillerunden er ændret. Genindlæs siden."},{status:409});
        let schedule;
        try { schedule = registrationSchedule(body); } catch(error) { return Response.json({error:error instanceof Error ? error.message : "Kontrollér tidsplanen."},{status:400}); }
        await db.update(events).set({...schedule,registrationScheduleCustom:true}).where(eq(events.id,event.id));
        return NextResponse.json(await state());
      }
      const registrationOpen=registrationIsOpen(event);
      if(['signup','cancel_signup'].includes(action) && body.eventId!==undefined && Number(body.eventId)!==event.id)
        return Response.json({error:'Spillerunden er ændret. Genindlæs siden.'},{status:409});
      if(event.planningInProgress && ['signup','cancel_signup','join_waitlist','request_match','accept_match_request','lookup_member'].includes(action))
        return Response.json({error:planningMessage},{status:400});
      const [ownSignup]=['signup','cancel_signup'].includes(action)
        ? await db.select().from(signups).where(and(eq(signups.eventId,event.id),eq(signups.playerId,user.id))).limit(1) : [];
      if(['signup','cancel_signup'].includes(action) && !canEditSignup(event,ownSignup))
        return Response.json({error:'Du kan kun rette eller fjerne eksisterende ønsker efter tilmeldingsfristen og indtil planlægningen starter.'},{status:400});
      // Recheck the event inside each write, so an already-open member page
      // cannot race the atomic planning lock set when a job is inserted.
      const memberWriteGuard=sql`EXISTS (SELECT 1 FROM events WHERE id=${event.id} AND planning_in_progress=0
        AND status=${event.status} AND registration_override=${event.registrationOverride}
        AND registration_opens_at=${event.registrationOpensAt} AND registration_closes_at=${event.registrationClosesAt})`;
      if(["request_match","accept_match_request","lookup_member"].includes(action)&&!registrationOpen)return Response.json({error:event.registrationOverride==="closed"?"Tilmeldingen er lukket af administratoren.":`Tilmeldingen er lukket. Tidsplan: ${new Date(event.registrationOpensAt).toLocaleDateString('da-DK',{timeZone:'Europe/Copenhagen'}) + ' kl. ' + new Date(event.registrationOpensAt).toLocaleTimeString('en-GB',{timeZone:'Europe/Copenhagen',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})} til ${new Date(event.registrationClosesAt).toLocaleDateString('da-DK',{timeZone:'Europe/Copenhagen'}) + ' kl. ' + new Date(event.registrationClosesAt).toLocaleTimeString('en-GB',{timeZone:'Europe/Copenhagen',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}.`},{status:400});
      if(action === 'join_waitlist') {
        if (Number(body.eventId) !== event.id) return Response.json({error:'Spillerunden er ændret. Genindlæs siden.'},{status:409});
        const [existingSignup] = await db.select({status:signups.status}).from(signups).where(and(eq(signups.eventId,event.id),eq(signups.playerId,user.id))).limit(1);
        if (existingSignup?.status === 'active') return Response.json({error:'Du er allerede tilmeldt og kan ikke skifte til venteliste, når tilmeldingen er lukket.'},{status:400});
        if (!waitlistIsOpen(event, await eventFirstMatchAt(event))) return Response.json({error:'Ventelisten er kun åben efter tilmeldingsfristen, når tilmeldingen er lukket, og før første kamp.'},{status:400});
        let input;
        try { input = signupInput(body,(await loadPlaySchedule()).times); if (input.nHours < 1) throw new Error('Vælg mindst 1 time.'); }
        catch(error) { return Response.json({error:error instanceof Error ? error.message : 'Kontrollér dine ønsker.'},{status:400}); }
        const changed=await db.all(sql`INSERT INTO signups(event_id,player_id,availability,requested_hours,status)
          SELECT ${event.id},${user.id},${JSON.stringify(input.szPossible)},${input.nHours},'waitlist' WHERE ${memberWriteGuard}
          ON CONFLICT(event_id,player_id) DO UPDATE SET availability=excluded.availability,requested_hours=excluded.requested_hours,status='waitlist'
          WHERE signups.status <> 'active' RETURNING id`);
        if(!changed.length)return Response.json({error:'Planlægning eller tilmelding er ændret. Genindlæs siden.'},{status:409});
        await activity(user.id,'booking');
        return NextResponse.json(await state());
      }
      if(action==="lookup_member"){
        const memberNo=String(body.memberNo??"").trim();
        if(!memberNo)return Response.json({found:false,error:"Indtast et medlemsnummer."},{status:400});
        if(memberNo===user.memberNo)return Response.json({found:false,error:"Du skal ikke invitere dig selv."},{status:400});
        const [member]=await db.select({name:players.name}).from(players).where(eq(players.memberNo,memberNo)).limit(1);
        return Response.json(member?{found:true,name:member.name}:{found:false,error:"Medlemsnummeret findes ikke i appen endnu. Spilleren skal først oprette en profil."});
      }else if(action==="signup"){
        await activity(user.id,"booking");
        let input;
        try {input=signupInput(body,(await loadPlaySchedule()).times);} catch(error) {return Response.json({error:error instanceof Error?error.message:"Kontrollér dine tidsønsker."},{status:400});}
        const availability=input.szPossible,requestedHours=input.nHours;
        const changed=registrationOpen
          ? await db.all(sql`INSERT INTO signups(event_id,player_id,availability,requested_hours,status)
              SELECT ${event.id},${user.id},${JSON.stringify(availability)},${requestedHours},'active' WHERE ${memberWriteGuard}
              ON CONFLICT(event_id,player_id) DO UPDATE SET availability=excluded.availability,requested_hours=excluded.requested_hours,status='active' RETURNING id`)
          : await db.update(signups).set({availability:JSON.stringify(availability),requestedHours})
              .where(and(eq(signups.id,ownSignup!.id),eq(signups.status,ownSignup!.status),sql`${signups.requestedHours} IS ${ownSignup!.requestedHours}`,eq(signups.availability,ownSignup!.availability),memberWriteGuard)).returning({id:signups.id});
        if(!changed.length)return Response.json({error:'Planlægning eller tilmelding er ændret. Genindlæs siden.'},{status:409});
        await activity(user.id,"booking");
      }else if(action==="cancel_signup") {
        const changed=await db.all(sql`INSERT INTO signups(event_id,player_id,status,requested_hours,availability)
          SELECT ${event.id},${user.id},'cancelled',0,'[]' WHERE ${memberWriteGuard}
          ON CONFLICT(event_id,player_id) DO UPDATE SET status='cancelled',requested_hours=0,availability='[]' RETURNING id`);
        if(!changed.length)return Response.json({error:'Planlægning eller tilmelding er ændret. Genindlæs siden.'},{status:409});
      }
      else if(action==="request_match"){
        const invited=Array.from(new Set((body.memberNos??[]).map((x:unknown)=>String(x).trim()).filter(Boolean))) as string[]; if(invited.length!==3||invited.includes(user.memberNo))return Response.json({error:"Angiv tre forskellige medlemsnumre."},{status:400});
        for(const memberNo of invited){
          const [member]=await db.select({id:players.id}).from(players).where(eq(players.memberNo,memberNo)).limit(1);
          if(!member)return Response.json({error:`Medlemsnummer ${memberNo} findes ikke i appen endnu. Spilleren skal først oprette en profil.`},{status:400});
        }
        await db.insert(matchRequests).values({eventId:event.id,creatorPlayerId:user.id,invitedMemberNos:JSON.stringify(invited),acceptedPlayerIds:JSON.stringify([user.id])});
      }else if(action==="accept_match_request"){
        const [req]=await db.select().from(matchRequests).where(and(eq(matchRequests.id,Number(body.id)),eq(matchRequests.eventId,event.id))).limit(1); if(!req||!JSON.parse(req.invitedMemberNos).includes(user.memberNo))return Response.json({error:"Invitationen findes ikke."},{status:404});
        const accepted=Array.from(new Set([...JSON.parse(req.acceptedPlayerIds),user.id])); await db.update(matchRequests).set({acceptedPlayerIds:JSON.stringify(accepted),status:accepted.length===4?"ready":"pending",completedAt:accepted.length===4?new Date().toISOString():null}).where(eq(matchRequests.id,req.id));
      }else if(action==="begin_substitute"){
        if(event.status!=="published")return Response.json({error:"Afløserfunktionen åbner, når kampplanen er offentliggjort."},{status:400});
        const [match]=await db.select().from(matches).where(and(eq(matches.id,Number(body.matchId)),eq(matches.eventId,event.id))).limit(1);
        if(!match||!JSON.parse(match.playerIds).includes(user.id))return Response.json({error:"Du står ikke på denne kamp."},{status:403});
        await db.insert(substitutions).values({eventId:event.id,matchId:match.id,outgoingPlayerId:user.id,status:"searching",updatedAt:new Date().toISOString()}).onConflictDoUpdate({target:[substitutions.matchId,substitutions.outgoingPlayerId],set:{replacementPlayerId:null,status:"searching",updatedAt:new Date().toISOString()}});
      }else if(action==="mark_substitute_unresolved"||action==="resume_substitute_search"){
        const [item]=await db.select().from(substitutions).where(and(eq(substitutions.matchId,Number(body.matchId)),eq(substitutions.outgoingPlayerId,user.id),eq(substitutions.eventId,event.id))).limit(1);
        if(!item)return Response.json({error:"Afløsersøgningen findes ikke."},{status:404});
        await db.update(substitutions).set({status:action==="mark_substitute_unresolved"?"unresolved":"searching",updatedAt:new Date().toISOString()}).where(eq(substitutions.id,item.id));
      }else if(action==="confirm_substitute"){
        const replacementPlayerId=Number(body.replacementPlayerId);
        const [item]=await db.select().from(substitutions).where(and(eq(substitutions.matchId,Number(body.matchId)),eq(substitutions.outgoingPlayerId,user.id),eq(substitutions.eventId,event.id))).limit(1);
        const [match]=await db.select().from(matches).where(and(eq(matches.id,Number(body.matchId)),eq(matches.eventId,event.id))).limit(1);
        if(!item||!match||item.status==="replaced")return Response.json({error:"Afløsersøgningen er ikke aktiv."},{status:400});
        const ids:number[]=JSON.parse(match.playerIds);
        if(!ids.includes(user.id))return Response.json({error:"Du står ikke længere på kampen."},{status:400});
        const [replacement]=await db.select().from(players).where(eq(players.id,replacementPlayerId)).limit(1);
        const [replacementSignup]=await db.select().from(signups).where(and(eq(signups.eventId,event.id),eq(signups.playerId,replacementPlayerId),eq(signups.status,"waitlist"))).limit(1);
        if(!replacement||!replacementSignup||!JSON.parse(replacementSignup.availability).includes(match.startTime))return Response.json({error:"Spilleren er ikke længere en mulig afløser til dette tidspunkt."},{status:400});
        const userLevel=user.adminLevel??user.selfLevel,replacementLevel=replacement.adminLevel??replacement.selfLevel;
        const levelDifference=Math.abs(levelScore(userLevel)-levelScore(replacementLevel));
        if(!Number.isFinite(levelDifference)||levelDifference>1)return Response.json({error:"Afløserens niveau ligger for langt fra dit eller kræver vurdering."},{status:400});
        const minutes=(time:string)=>{const [hours,mins]=time.split(":").map(Number);return hours*60+mins;};
        const occupied=await db.select().from(matches).where(eq(matches.eventId,event.id));
        const hasOverlap=occupied.some((other)=>JSON.parse(other.playerIds).includes(replacementPlayerId)&&minutes(other.startTime)<minutes(match.startTime)+60&&minutes(match.startTime)<minutes(other.startTime)+60);
        if(hasOverlap)return Response.json({error:"Spilleren har allerede en kamp på dette tidspunkt."},{status:400});
        await db.update(matches).set({playerIds:JSON.stringify(ids.map((id)=>id===user.id?replacementPlayerId:id))}).where(eq(matches.id,match.id));
        await db.update(substitutions).set({replacementPlayerId,status:"replaced",updatedAt:new Date().toISOString()}).where(eq(substitutions.id,item.id));
        await db.update(signups).set({status:"active"}).where(eq(signups.id,replacementSignup.id));
      }else{
        if(user.role!=="admin")return Response.json({error:"Kun administratoren kan gøre dette."},{status:403});
        if(action==="set_registration"){
          if(!["auto","open","closed"].includes(body.mode))return Response.json({error:"Vælg åben, lukket eller tidsplan."},{status:400});
          await db.update(events).set({registrationOverride:body.mode}).where(eq(events.id,event.id));
        }
        else if(action==="end_test"){
          if(!event.testActive)return Response.json({error:"Der er ingen aktiv testrunde."},{status:400});
          await db.update(events).set({testActive:false,registrationOverride:"closed"}).where(eq(events.id,event.id));
        }
        else if(action==="generate"){
          return Response.json({error:'Brug “Algoritme foreslå kampe” under Kampplan Admin.'},{status:400});
        }
        else if(action==="publish")await db.update(events).set({status:"published",publishedAt:new Date().toISOString(),planningInProgress:false}).where(eq(events.id,event.id));
        else if(action==="set_level")await db.update(players).set({adminLevel:body.level||null}).where(eq(players.id,Number(body.playerId)));
        else if(action==="update_match") {
          const {slots}=await loadPlaySchedule();
          if(!slots.some(s=>s.court===Number(body.court)&&s.startTime===String(body.startTime)))return Response.json({error:'Banen er ikke til rådighed på dette tidspunkt.'},{status:400});
          await db.update(matches).set({court:Number(body.court),startTime:String(body.startTime),playerIds:JSON.stringify(body.playerIds.map(Number)),locked:Boolean(body.locked)}).where(and(eq(matches.id,Number(body.id)),eq(matches.eventId,event.id)));
        }
        else if(action==="mark_absent")await db.update(players).set({suspendedEventId:event.id}).where(eq(players.id,Number(body.playerId)));
      }
    }
    return NextResponse.json(await state());
  }catch(error){if(error instanceof ArrangementContextError)return Response.json({error:error.message},{status:400});if(error instanceof MfaError)return Response.json({error:error.message},{status:error.status,headers:{'Cache-Control':'no-store'}});const message=error instanceof Error?error.message:"Noget gik galt";return Response.json({error:message.includes("UNIQUE")?"Medlemsnummeret er allerede oprettet. Vælg “Log ind” og brug din personlige kode.":message},{status:500});}
}
