import { and, asc, desc, eq, gte, lt, ne, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { events, matches, players, signups } from '../db/schema';
import {loadForbiddenPairs, loadOptimizerDefaults, loadPlaySchedule, loadOptimizerResources, loadOptimizerPriorities} from './optimizer-defaults-server';
import { ensureEvent } from './schedule';
import {tournamentRoundTimes} from './arrangements';
import {tournamentConfig} from './tournament-format';
import {arrangements} from '../db/schema';
import { registrationIsOpen } from './registration';
import { copenhagenDate } from './calendar';
import {ageFromBirthYear, currentYear} from './birth-year';
import { normalizeKampplanRows } from './kampplan-rows';
import { HISTORY_START, parseAlgorithmWeights, validateOptimizerInput, validateProposal, type HistoryRound, type OptimizerInput, type ProposedMatch } from './optimizer';

// No credentials in the snapshot. The same SQL is used in the atomic save condition.
export function optimizerRevisionSql(eventId: number) {
  return sql`json_array(
    (SELECT json_group_array(json_array(id,slug,format)) FROM (SELECT * FROM arrangements ORDER BY id)),
    (SELECT json_group_array(json_array(member_a,member_b)) FROM (SELECT * FROM forbidden_pairs ORDER BY member_a,member_b)),
    json(COALESCE((SELECT json_remove(weights,'$.optimizerPriorities') FROM optimizer_defaults WHERE id = 1),'{}')),
    (SELECT json_group_array(player_id) FROM (SELECT player_id FROM profile_privacy WHERE closed_at IS NOT NULL ORDER BY player_id)),
    (SELECT json_group_array(json_array(id,arrangement_id,format_config,date,status,registration_opens_at,registration_closes_at,registration_schedule_custom,registration_override,imported_kampplan,is_test,test_active,archived)) FROM (SELECT * FROM events ORDER BY id)),
    (SELECT json_group_array(json_array(id,member_no,name,christin_ranking,birth_year,gender,spouse_no,spouse_mode,suspended_event_id)) FROM (SELECT * FROM players ORDER BY id)),
    (SELECT json_group_array(json_array(id,player_id,availability,requested_hours,signup_order,status)) FROM (SELECT * FROM signups WHERE event_id = ${eventId} ORDER BY id)),
    (SELECT json_group_array(json_array(id,event_id,court,start_time,player_ids,locked)) FROM (SELECT * FROM matches ORDER BY id))
  )`;
}

export async function loadOptimizerInput(eventId: number, weights: unknown, forScoring = false, manualEdit = false, registrationsOnly = false) {
  const db = getDb();
  const [target] = await db.select({format:arrangements.format,event:events}).from(events)
    .innerJoin(arrangements,eq(events.arrangementId,arrangements.id)).where(eq(events.id,eventId)).limit(1);
  const tournament=target?.format==='new_year';
  const event = tournament?target.event:await ensureEvent();
  const revisionRows = await db.all<{revision: string}>(sql`SELECT ${optimizerRevisionSql(eventId)} AS revision`);
  const revision = revisionRows[0].revision;
  const config=tournament?tournamentConfig(JSON.parse(event!.formatConfig||'null')):null;
  const schedule=config?{courtOrder:{whole:config.courts,half:config.courts},slots:tournamentRoundTimes(config.firstStart,config).flatMap(round=>config.courts.map(court=>({court,startTime:round.startTime})))}:await loadPlaySchedule();
  const {courtOrder,slots}=schedule;
  if (!event || event.id !== eventId) throw new Error('Spillerunden er ændret. Genindlæs siden.');
  if(event.archived||event.status==='cancelled')throw new Error('Spilledagen er ikke aktiv.');
  if (!forScoring && event.status !== 'draft') throw new Error('Der kan kun foreslås kampe for en kladde.');
  if (!forScoring && (registrationIsOpen(event) || event.registrationOverride === 'auto' && new Date() < new Date(event.registrationClosesAt)))
    throw new Error('Luk tilmeldingen, før der foreslås kampe.');
  const now = new Date();
  const members = await db.select({id: players.id, memberNo: players.memberNo, name: players.name, cr: players.christinRanking, spouseNo: players.spouseNo, spouseMode: players.spouseMode, birthYear: players.birthYear, gender: players.gender, suspendedEventId: players.suspendedEventId}).from(players).orderBy(asc(players.id));
  const registrations = await db.select().from(signups).where(and(eq(signups.eventId, event.id), ne(signups.status, 'cancelled'))).orderBy(asc(signups.signupOrder), asc(signups.id));
  const existing = await db.select().from(matches).where(eq(matches.eventId, event.id));
  const closed = new Set((await db.all<{player_id:number}>(sql`SELECT player_id FROM profile_privacy WHERE closed_at IS NOT NULL`)).map(p=>p.player_id));
  const people = new Map(members.map(p => [p.id, p]));
  const nativeMatch = (m: typeof matches.$inferSelect): ProposedMatch => {
    const ids = JSON.parse(m.playerIds) as number[];
    if (![2, 4].includes(ids.length)) throw new Error('En tidligere eller låst kamp har et ugyldigt antal spillere.');
    return {court: m.court, startTime: m.startTime, team1: ids.slice(0, ids.length / 2), team2: ids.slice(ids.length / 2)};
  };
  const previous = tournament?[]:await db.select().from(events).where(and(
    eq(events.arrangementId,event.arrangementId),gte(events.date, HISTORY_START), lt(events.date, event.date), lt(events.date, copenhagenDate()), eq(events.status, 'published'), eq(events.isTest, false),
  )).orderBy(desc(events.date));
  const history: HistoryRound[] = [];
  const normalize = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('da-DK');
  const resolve = (name: string) => {
    const found = members.filter(p => normalize(p.name) === normalize(name));
    if (found.length !== 1) throw new Error(`Navnet “${name}” i kamphistorikken kan ikke knyttes entydigt til et medlem. Ret historikken, før algoritmen bruges.`);
    return found[0].id;
  };
  for (const round of previous) {
    const stored = await db.select().from(matches).where(eq(matches.eventId, round.id)).orderBy(asc(matches.startTime), asc(matches.court));
    const imported = round.importedKampplan ? normalizeKampplanRows(JSON.parse(round.importedKampplan)) : [];
    // New algorithm plans carry stable IDs in the stored native matches; old Excel plans use names.
    const isAlgorithmPlan = round.importedKampplan && (JSON.parse(round.importedKampplan)[0]?._optimizerRevision);
    const games = isAlgorithmPlan || !imported.length ? stored.map(nativeMatch) : imported.map(row => ({
      team1: [row.D, row.E].filter(Boolean).map(resolve), team2: [row.F, row.G].filter(Boolean).map(resolve),
    }));
    if (!games.length) continue;
    history.push({date: round.date, matches: games});
    if (history.length === 3) break;
  }
  const input: OptimizerInput = {
    ...(tournament?{format:'new_year' as const,tournamentTiming:{roundCount:config!.roundCount,matchMinutes:config!.matchMinutes,intervalMinutes:config!.intervalMinutes}}:{}),
    optimizerPriorities: await loadOptimizerPriorities(),
    forbiddenMemberPairs: await loadForbiddenPairs(),
    optimizerResources: await loadOptimizerResources(),
    players: registrations.filter(s => (tournament?s.status==='active':(s.requestedHours ?? 0) > 0) && !closed.has(s.playerId) && people.get(s.playerId)?.suspendedEventId !== event.id).map(s => {
      const p = people.get(s.playerId);
      if (!p) throw new Error('En tilmeldt spiller findes ikke længere.');
      return {id: p.id, memberNo: p.memberNo, spouseNo: p.spouseNo, spouseMode: p.spouseMode, cr: p.cr!, age: ageFromBirthYear(p.birthYear, now), gender: p.gender, availability: tournament?tournamentRoundTimes(config!.firstStart,config!).map(r=>r.startTime):JSON.parse(s.availability), requestedHours: tournament?Math.min(3,config!.roundCount):s.requestedHours!, signupOrder: s.signupOrder!, status: s.status as 'active' | 'waitlist'};
    }),
    slots,
    locked: existing.filter(m => m.locked).map(nativeMatch), history, weights: parseAlgorithmWeights({...await loadOptimizerDefaults(), ...(weights as Record<string, unknown> ?? {})}),
  };
  // Background jobs may replace a published plan, but must never include the
  // unregistered candidates used for scoring and manual editing.
  if(tournament&&!registrationsOnly&&(manualEdit||forScoring)&&event.importedKampplan) {
    const count=JSON.parse(event.importedKampplan)[0]?._optimizerAllocatedMatches;
    if(count!==2&&count!==3)throw new Error('Turneringens gemte kampfordeling mangler.');
    input.equalMatchCount=count;
  }
  if (!tournament && !registrationsOnly && (manualEdit || forScoring)) {
    const registered = new Set(input.players.map(p=>p.id));
    for (const p of members) if (!registered.has(p.id) && !closed.has(p.id) && p.suspendedEventId !== event.id) {
      input.players.push({id:p.id,memberNo:p.memberNo,cr:p.cr!,gender:p.gender,age:ageFromBirthYear(p.birthYear,now),
        spouseNo:p.spouseNo,spouseMode:p.spouseMode,availability:[...new Set(slots.map(s=>s.startTime))],
        requestedHours:3,signupOrder:p.id,status:'active',manualCandidate:true});
    }
  } else validateOptimizerInput(input);
  if (registrationsOnly || !forScoring && !manualEdit) validateProposal(input.locked, input, {partial: true});
  const after = await db.all<{revision: string}>(sql`SELECT ${optimizerRevisionSql(eventId)} AS revision`);
  if (after[0].revision !== revision) throw new Error('Data blev ændret under indlæsningen. Prøv igen.');
  const fingerprintBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({revision, weights: input.weights, year: currentYear(now)})));
  const fingerprint = Array.from(new Uint8Array(fingerprintBytes), b => b.toString(16).padStart(2, '0')).join('');
  return {input, fingerprint, revision, names: new Map(members.map(p => [p.id, p.name])), event, courtOrder,
    storedPlan:existing.map(nativeMatch)};
}
