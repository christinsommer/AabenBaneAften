import {parseForbiddenPairs} from './forbidden-pairs.ts';
import {parseOptimizerPriorities,type OptimizerPriority} from './optimizer-priorities.ts';
import {matchFormat,tournamentTiming,type TournamentTiming,type OptimizerFormat} from './match-format.ts';

export const algorithmWeightDefaults = {
  FactorMatchDifference: 40, FactorSameTeamDifference: 15, FactorDistanceSameTeamA: 2, FactorSameTeamLastWeek: 20, FactorSameTeam3Weeks: 10,
  FactorOpponentLastWeek: 5, FactorOpponentThisWeek: 5, FactorDoubleSameSex: 5, FactorSingle: 10, Factor3OfAKind: 30, FactorAge: 0,
};
export type AlgorithmWeights = typeof algorithmWeightDefaults;
export type OptimizerPlayer = {
  manualCandidate?: boolean;
  spouseNo?: number | null; spouseMode?: number | null;
  id: number; memberNo: string; cr: number; gender: 'M' | 'K'; age: number | null;
  availability: string[]; requestedHours: number; signupOrder: number; status: 'active' | 'waitlist';
};
export type ProposedMatch = { court: number; startTime: string; team1: number[]; team2: number[] };
export type HistoryRound = { date: string; matches: { team1: number[]; team2: number[] }[] };
export type OptimizerInput = {
  format?: OptimizerFormat;
  equalMatchCount?: 2 | 3;
  tournamentTiming?:TournamentTiming;
  optimizerPriorities?: OptimizerPriority[];
  forbiddenMemberPairs?: [string, string][];
  optimizerResources?: {cpu:number;seconds:number};
  players: OptimizerPlayer[]; slots: { court: number; startTime: string }[];
  history: HistoryRound[]; locked: ProposedMatch[]; weights: AlgorithmWeights;
};
export const HISTORY_START = '2026-09-18';

export const minutes = (time: string) => {
  if (!/^\d{2}:\d{2}$/.test(time)) throw new Error('Ugyldigt tidspunkt.');
  const [h, m] = time.split(':').map(Number);
  if (h > 23 || m > 59) throw new Error('Ugyldigt tidspunkt.');
  return h * 60 + m;
};
export const pairKey = (a: number, b: number) => a < b ? `${a}:${b}` : `${b}:${a}`;
export function spouseTogether(a: OptimizerPlayer, b: OptimizerPlayer) {
  return a.spouseMode === 2 && a.spouseNo === Number(b.memberNo) || b.spouseMode === 2 && b.spouseNo === Number(a.memberNo);
}
export function spousePairs(input: OptimizerInput) {
  const pairs = new Map<string, {a: OptimizerPlayer; b: OptimizerPlayer; mode: number}>();
  for (const a of input.players) {
    if (a.spouseNo == null) continue;
    const found = input.players.filter(b => Number(b.memberNo) === a.spouseNo);
    if (found.length > 1) throw new Error('Partnerens medlemsnummer er ikke entydigt.');
    const b = found[0];
    if (!b) continue;
    const key = pairKey(a.id, b.id);
    pairs.set(key, {a,b,mode: Math.max(a.spouseMode!, pairs.get(key)?.mode ?? 0)});
  }
  return [...pairs.values()];
}
export function parseAlgorithmWeights(raw: unknown): AlgorithmWeights {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Vægtene mangler.');
  return Object.fromEntries(Object.entries(algorithmWeightDefaults).map(([key, fallback]) => {
    const value = (raw as Record<string, unknown>)[key];
    const number = value === '' || value === undefined ? fallback : value;
    if (typeof number !== 'number' || !Number.isSafeInteger(number) || Math.abs(number) > 1_000_000)
      throw new Error(`${key} skal være et heltal mellem -1000000 og 1000000.`);
    return [key, number];
  })) as AlgorithmWeights;
}

export function historyRelations(history: HistoryRound[]) {
  const partners = new Set<string>(), lastPartners = new Set<string>(), lastOpponents = new Set<string>();
  history.forEach((round, index) => round.matches.forEach(match => {
    for (const team of [match.team1, match.team2]) {
      if (team.length === 2) {
        const key = pairKey(team[0], team[1]);
        partners.add(key);
        if (index === 0) lastPartners.add(key);
      }
    }
    if (index === 0) for (const a of match.team1) for (const b of match.team2) lastOpponents.add(pairKey(a, b));
  }));
  return { partners, lastPartners, lastOpponents };
}

export function scoreMatch(match: ProposedMatch, input: OptimizerInput, plan: readonly ProposedMatch[] = []) {
  const byId = new Map(input.players.map(p => [p.id, p]));
  const a = match.team1.map(id => byId.get(id)!), b = match.team2.map(id => byId.get(id)!);
  const sum = (team: OptimizerPlayer[], key: 'cr' | 'age') => team.reduce((total, p) => total + (p[key] ?? 0), 0);
  const balanceDifference = Math.abs(sum(a, 'cr') - sum(b, 'cr'));
  const double = a.length === 2;
  const women = [...a, ...b].filter(p => p.gender === 'K').length;
  const mix = !double ? 5 : women === 2 ? 0 : women === 0 || women === 4 ? 1 : 2;
  const agePair = (team: OptimizerPlayer[]) => team.every(p=>p.age!=null) ? Math.abs(team[0].age! - team[1].age!) : 0;
  const balanceAge = (double ? agePair(a) + agePair(b) : 0)
    + ([...a,...b].every(p=>p.age!=null) ? Math.abs(sum(a, 'age') - sum(b, 'age')) : 0);
  const relations = historyRelations(input.history);
  let sameTeamLastWeek = 0, sameTeam3Weeks = 0, opponentLastWeek = 0;
  for (const team of [a, b]) if (double) {
    const key = pairKey(team[0].id, team[1].id);
    sameTeamLastWeek += Number(relations.lastPartners.has(key));
    sameTeam3Weeks += Number(relations.partners.has(key));
  }
  for (const p of a) for (const q of b) opponentLastWeek += Number(relations.lastOpponents.has(pairKey(p.id, q.id)));
  // Charge each unordered opponent pair once per meeting after its first.
  // Chronological attribution keeps per-match scores independent of row order.
  const earlierOpponents = new Set<string>();
  for (const previous of plan) if (minutes(previous.startTime) < minutes(match.startTime) ||
    minutes(previous.startTime) === minutes(match.startTime) && previous.court < match.court) {
    for (const p of previous.team1) for (const q of previous.team2) earlierOpponents.add(pairKey(p, q));
  }
  let opponentThisWeek = 0;
  for (const p of a) for (const q of b) opponentThisWeek += Number(earlierOpponents.has(pairKey(p.id, q.id)));
  const w = input.weights;
  const balanceSameTeamDifference = w.FactorSameTeamDifference * (double
    ? (spouseTogether(a[0],a[1]) ? 0 : Math.abs(a[0].cr - a[1].cr)) + (spouseTogether(b[0],b[1]) ? 0 : Math.abs(b[0].cr - b[1].cr)) : 0);
  const score = 100 - w.FactorMatchDifference * balanceDifference - w.FactorSameTeamLastWeek * sameTeamLastWeek
    - w.FactorSameTeam3Weeks * sameTeam3Weeks - w.FactorOpponentLastWeek * opponentLastWeek - w.FactorOpponentThisWeek * opponentThisWeek
    - (!double ? w.FactorSingle : women === 2 ? 0 : women === 0 || women === 4 ? w.FactorDoubleSameSex : w.Factor3OfAKind) - w.FactorAge * balanceAge - balanceSameTeamDifference;
  return { score, balanceDifference, balanceSameTeamDifference, balanceAge, mix, sameTeamLastWeek, sameTeam3Weeks, opponentLastWeek, opponentThisWeek };
}

export function validateOptimizerInput(input: OptimizerInput) {
  matchFormat(input.format,input.tournamentTiming);
  if(input.equalMatchCount!==undefined&&(input.format!=='new_year'||![2,3].includes(input.equalMatchCount)))throw new Error('Ugyldig kampfordeling.');
  if(input.optimizerPriorities!==undefined)parseOptimizerPriorities(input.optimizerPriorities);
  parseForbiddenPairs(input.forbiddenMemberPairs ?? []);
  parseAlgorithmWeights(input.weights);
  if (input.players.length > 200) throw new Error('Der kan højst beregnes for 200 spillere ad gangen.');
  if(input.format==='new_year') {
    const timing=tournamentTiming(input.tournamentTiming);
    const starts=[...new Set(input.slots.map(slot=>minutes(slot.startTime)))].sort((a,b)=>a-b);
    if(starts.length!==timing.roundCount||starts.some((time,index)=>index>0&&time-starts[index-1]!==timing.matchMinutes+timing.intervalMinutes)||starts.at(-1)!+timing.matchMinutes>=1440||input.history.length)
      throw new Error('Turneringens runder skal følge de angivne spilletider uden fælles historik.');
  }
  const ids = new Set<number>(), members = new Set<string>();
  for (const p of input.players) {
    if ((p.spouseNo != null || p.spouseMode != null) &&
      (!Number.isSafeInteger(p.spouseNo) || p.spouseNo! <= 0 || p.spouseNo === Number(p.memberNo) || ![1,2].includes(p.spouseMode!)))
      throw new Error('Ugyldig partnerbetingelse.');
    if (!Number.isSafeInteger(p.id) || ids.has(p.id) || members.has(p.memberNo)) throw new Error('Dubleret eller ugyldig spiller.');
    ids.add(p.id); members.add(p.memberNo);
    if (!Number.isInteger(p.cr) || p.cr < 1 || p.cr > 9) throw new Error(`Medlem ${p.memberNo} mangler en gyldig CR (1–9).`);
    if (!['M', 'K'].includes(p.gender)) throw new Error(`Medlem ${p.memberNo} mangler køn.`);
    if (!Number.isInteger(p.requestedHours) || p.requestedHours < 1 || p.requestedHours > 3) throw new Error('Ugyldigt timeønske.');
    if(input.format==='new_year'&&(p.requestedHours!==Math.min(3,tournamentTiming(input.tournamentTiming).roundCount)||new Set(p.availability).size!==tournamentTiming(input.tournamentTiming).roundCount))throw new Error('En turneringsdeltager skal være til rådighed i alle runder.');
    if (!Number.isSafeInteger(p.signupOrder) || p.signupOrder < 1 || !['active', 'waitlist'].includes(p.status)) throw new Error('Ugyldig tilmeldingsrækkefølge eller status.');
    if (!Array.isArray(p.availability) || p.availability.some(t => !input.slots.some(s => s.startTime === t))) throw new Error(`Medlem ${p.memberNo} har spilleønsker uden for de aktuelle spilletider. Opdatér tilmeldingen.`);
    if (p.age != null && (!Number.isInteger(p.age) || p.age < 0 || p.age > 120))
      throw new Error('Alder skal være ukendt eller et heltal fra 0 til 120.');
  }
  for (const slot of input.slots) minutes(slot.startTime);
}

// Independent of CP-SAT: never trust a solver response or a client-submitted proposal.
export function validateProposal(raw: unknown, input: OptimizerInput, options: {manualEdit?: boolean; partial?: boolean} = {}): ProposedMatch[] {
  if (options.manualEdit) input = manualPlanInput(raw, input);
  validateOptimizerInput(input);
  const format=matchFormat(input.format,input.tournamentTiming);
  const occupiedMinutes=format.matchMinutes+format.changeoverMinutes;
  if (!Array.isArray(raw) || raw.length > input.slots.length) throw new Error('Ugyldigt antal kampe.');
  const people = new Map(input.players.map(p => [p.id, p]));
  const usage = new Map<number, number[]>(), courtUsage = new Map<number, number[]>();
  const partners = new Set<string>();
  const result: ProposedMatch[] = [];
  for (const row of raw) {
    if (!row || !Array.isArray(row.team1) || !Array.isArray(row.team2) || ![1, 2].includes(row.team1.length) || row.team1.length !== row.team2.length)
      throw new Error('En kamp skal være to mod to eller én mod én.');
    if (!input.slots.some(s => s.court === row.court && s.startTime === row.startTime)) throw new Error('Banen er ikke til rådighed på dette tidspunkt.');
    const ids = [...row.team1, ...row.team2] as number[];
    if (new Set(ids).size !== ids.length || ids.some(id => !people.has(id))) throw new Error('En spiller mangler tilmelding eller optræder flere gange i samme kamp.');
    const players = ids.map(id => people.get(id)!);
    for (const a of players) for (const b of players)
      if (!spouseTogether(a,b) && Math.abs(a.cr - b.cr) > 3) throw new Error('CR-forskellen i en kamp er større end 3.');
    if ((input.forbiddenMemberPairs ?? []).some(pair => pair.every(no => players.some(p => p.memberNo === no)))) throw new Error('Kampen indeholder en forbudt spillerkombination.');
    if (ids.length === 4) for (const team of [row.team1, row.team2]) {
      const [a, b] = team.map((id: number) => people.get(id)!);
      if (!options.manualEdit && !spouseTogether(a,b) && Math.min(a.cr, b.cr) <= 4 && Math.abs(a.cr - b.cr) > input.weights.FactorDistanceSameTeamA)
        throw new Error('CR-forskellen mellem makkere overskrider FactorDistanceSameTeamA.');
    }
    if (ids.length === 4 && players.filter(p => p.gender === 'K').length === 2 && people.get(row.team1[0])!.gender === people.get(row.team1[1])!.gender)
      throw new Error('Mixed double kræver én mand og én kvinde på hvert hold.');
    const start = minutes(row.startTime);
    if(ids.length===2&&(format.singlesAfter===null||start<minutes(format.singlesAfter)))throw new Error(format.singlesAfter===null?'Turneringen tillader kun double.':`Single er først tilladt fra kl. ${format.singlesAfter}.`);
    const courtTimes = courtUsage.get(row.court) ?? [];
    if (courtTimes.some(t => Math.abs(t - start) < occupiedMinutes)) throw new Error('To kampe overlapper på samme bane eller mangler skiftetid.');
    courtUsage.set(row.court, [...courtTimes, start]);
    for (const p of players) {
      if (!p.availability.includes(row.startTime)) throw new Error(`Medlem ${p.memberNo} kan ikke spille på tidspunktet.`);
      const times = usage.get(p.id) ?? [];
      if (times.some(t => Math.abs(t - start) < occupiedMinutes)) throw new Error(`Medlem ${p.memberNo} har overlappende kampe eller mangler skiftetid.`);
      if (times.length >= p.requestedHours) throw new Error(`Medlem ${p.memberNo} får flere timer end ønsket.`);
      usage.set(p.id, [...times, start]);
    }
    result.push({ court: row.court, startTime: row.startTime, team1: [...row.team1], team2: [...row.team2] });
  }
  const key = (m: ProposedMatch) => `${m.court}/${m.startTime}/${[m.team1.slice().sort((a,b) => a-b).join(','), m.team2.slice().sort((a,b) => a-b).join(',')].sort().join('/')}`;
  for (const locked of input.locked) if (!result.some(m => key(m) === key(locked))) throw new Error('En låst kamp er ændret eller mangler.');
  for (const match of result) for (const team of [match.team1,match.team2]) if (team.length === 2) {
    const [a,b] = team.map(id => people.get(id)!);
    const key = pairKey(a.id,b.id);
    if (!spouseTogether(a,b) && partners.has(key))
      throw new Error(`Medlem ${a.memberNo} og ${b.memberNo} må kun være makkere én gang i kampplanen.`);
    partners.add(key);
  }
  if (!options.partial) for (const {a,b,mode} of spousePairs(input)) {
    const aTimes = (usage.get(a.id) ?? []).slice().sort((x,y) => x-y);
    const bTimes = (usage.get(b.id) ?? []).slice().sort((x,y) => x-y);
    const tolerance = mode === 1 ? 30 : 0;
    if (aTimes.length !== bTimes.length || aTimes.some((time, index) => Math.abs(time - bTimes[index]) > tolerance))
      throw new Error(`Medlem ${a.memberNo} og ${b.memberNo} skal spille samtidigt${mode === 1 ? ' med højst 30 minutters forskydning' : ''}.`);
    if (mode === 2 && result.some(m => [m.team1,m.team2].some(team => team.includes(a.id) !== team.includes(b.id))))
      throw new Error(`Medlem ${a.memberNo} og ${b.memberNo} skal spille sammen på samme hold.`);
  }
  if (!options.partial) for (const [id, times] of usage) {
    times.sort((a, b) => a - b);
    if (times.some((time, i) => i > 0 && time - times[i - 1] > format.matchMinutes+format.maxRestMinutes))
      throw new Error(`Medlem ${people.get(id)!.memberNo} har mere end ${format.maxRestMinutes} minutters pause mellem kampe.`);
  }
  if(!options.partial&&format.equalAllocation&&input.players.length) {
    const counts=input.players.map(p=>(usage.get(p.id)??[]).length);
    if(![2,3].includes(counts[0])||counts.some(count=>count!==counts[0])||input.equalMatchCount!==undefined&&counts[0]!==input.equalMatchCount)
      throw new Error('Alle tilmeldte skal have præcis tre eller præcis to kampe.');
  }
  return result.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.court - b.court);
}

// Unregistered members are available to the editor, but only selected members
// participate in validation (including partner rules and the 200-player limit).
export function manualPlanInput(raw: unknown, input: OptimizerInput): OptimizerInput {
  const ids = new Set(Array.isArray(raw) ? raw.flatMap(m => m && Array.isArray(m.team1) && Array.isArray(m.team2) ? [...m.team1,...m.team2] : []) : []);
  return {...input, players:input.players.filter(p => !p.manualCandidate || ids.has(p.id))};
}

export function withoutEmptyMatches(raw: unknown): unknown {
  return Array.isArray(raw) ? raw.filter(m => !(m && Array.isArray(m.team1) && Array.isArray(m.team2) && m.team1.length === 0 && m.team2.length === 0)) : raw;
}

export function proposalRows(matches: ProposedMatch[], names: Map<number, string>, format?:OptimizerFormat,timing?:TournamentTiming) {
  return matches.map(m => {
    const end = minutes(m.startTime) + matchFormat(format,timing).matchMinutes;
    return { A: m.startTime, B: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`, C: String(m.court),
      D: names.get(m.team1[0])!, E: m.team1.length === 2 ? names.get(m.team1[1])! : '',
      F: names.get(m.team2[0])!, G: m.team2.length === 2 ? names.get(m.team2[1])! : '' };
  });
}
