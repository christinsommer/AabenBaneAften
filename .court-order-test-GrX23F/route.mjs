var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// lib/optimizer-priorities.ts
var optimizerObjectives = [
  { id: "active:1", label: "Aktive: f\xF8rste time", description: "Flest mulige aktive f\xE5r mindst \xE9n time inden for deres \xF8nsker." },
  { id: "active:2", label: "Aktive: anden time", description: "Flest mulige aktive f\xE5r mindst to timer inden for deres \xF8nsker." },
  { id: "active:3", label: "Aktive: tredje time", description: "Flest mulige aktive f\xE5r tre timer, hvis de har \xF8nsket det." },
  { id: "active:signupOrder", label: "Aktive: tilmeldingsr\xE6kkef\xF8lge", description: "Spillertimer v\xE6gtes efter tilmeldingsr\xE6kkef\xF8lgen: tidligere tilmeldte har h\xF8jere v\xE6gt. G\xE6lder b\xE5de f\xF8rste time og ekstra timer." },
  { id: "waitlist:1", label: "Venteliste: f\xF8rste time", description: "Flest mulige p\xE5 ventelisten f\xE5r mindst \xE9n time inden for deres \xF8nsker." },
  { id: "waitlist:2", label: "Venteliste: anden time", description: "Flest mulige p\xE5 ventelisten f\xE5r mindst to timer inden for deres \xF8nsker." },
  { id: "waitlist:3", label: "Venteliste: tredje time", description: "Flest mulige p\xE5 ventelisten f\xE5r tre timer, hvis de har \xF8nsket det." },
  { id: "waitlist:signupOrder", label: "Venteliste: tilmeldingsr\xE6kkef\xF8lge", description: "Spillertimer p\xE5 ventelisten v\xE6gtes efter tilmeldingsr\xE6kkef\xF8lgen. G\xE6lder b\xE5de f\xF8rste time og ekstra timer." },
  { id: "matches", label: "Antal kampe", description: "Flest mulige kampe, uden at forringe tidligere prioriteter." },
  { id: "score", label: "Kvalitetsscore", description: "H\xF8jest mulig samlet score med de konfigurerede faktorer. Dette er ikke en gennemsnitsscore; m\xE5let kan foretr\xE6kke f\xE6rre kampe, hvis ekstra kampe har negativ score." },
  { id: "early", label: "Tidlige spilletider", description: "Flere spillertimer p\xE5 de tidligste tidspunkter. Et tidligere tidspunkt prioriteres over alle senere tidspunkter." },
  { id: "courts", label: "Banepr\xE6ference", description: "Foretr\xE6k banerne i den konfigurerede baner\xE6kkef\xF8lge." }
];
var defaultOptimizerPriorities = optimizerObjectives.map(({ id }) => ({ id, enabled: true }));
function parseOptimizerPriorities(value) {
  if (!Array.isArray(value) || value.length !== optimizerObjectives.length) throw new Error("Prioriteringen skal indeholde alle 12 m\xE5l.");
  const remaining = new Set(optimizerObjectives.map((p) => p.id));
  return value.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || !remaining.delete(entry.id) || typeof entry.enabled !== "boolean")
      throw new Error("Hvert m\xE5l skal optr\xE6de \xE9n gang med en gyldig til/fra-v\xE6rdi.");
    return { id: entry.id, enabled: entry.enabled };
  });
}

// lib/forbidden-pairs.ts
function parseForbiddenPairs(raw) {
  if (!Array.isArray(raw) || raw.length > 1e3) throw new Error("Listen m\xE5 h\xF8jst indeholde 1000 spillerpar.");
  const seen = /* @__PURE__ */ new Set();
  return raw.map((pair) => {
    if (!Array.isArray(pair) || pair.length !== 2 || pair.some((n) => typeof n !== "string" || !n.trim()) || pair[0] === pair[1])
      throw new Error("V\xE6lg to forskellige medlemmer i hvert par.");
    const sorted = [...pair].sort();
    const key = JSON.stringify(sorted);
    if (seen.has(key)) throw new Error("Det samme spillerpar er valgt flere gange.");
    seen.add(key);
    return sorted;
  });
}

// test:context
var getCloudflareContext = () => ({ env: globalThis.__courtOrderTest.env });

// lib/optimizer-defaults-server.ts
import { eq } from "drizzle-orm";

// lib/optimizer-resources.ts
var defaultOptimizerResources = { cpu: 4, seconds: 600 };
function parseOptimizerResources(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Angiv CPU og tid for optimeringen.");
  const raw = value;
  const cpu = Number(raw.cpu), seconds = Number(raw.seconds);
  if (!["string", "number"].includes(typeof raw.cpu) || !Number.isInteger(cpu) || cpu < 1 || cpu > 32) throw new Error("CPU skal v\xE6re et heltal fra 1 til 32.");
  if (!["string", "number"].includes(typeof raw.seconds) || !Number.isInteger(seconds) || seconds < 1 || seconds > 900) throw new Error("Tid skal v\xE6re et heltal fra 1 til 900 sekunder.");
  return { cpu, seconds };
}

// db/index.ts
import { drizzle } from "drizzle-orm/d1";

// db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  arrangements: () => arrangements,
  authRateLimits: () => authRateLimits,
  events: () => events,
  feedback: () => feedback,
  matchRequests: () => matchRequests,
  matches: () => matches,
  optimizerDefaults: () => optimizerDefaults,
  optimizerJobs: () => optimizerJobs,
  pinResetTokens: () => pinResetTokens,
  players: () => players,
  registrationDefaults: () => registrationDefaults,
  sessions: () => sessions,
  signups: () => signups,
  substitutions: () => substitutions
});
import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
var authRateLimits = sqliteTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: integer("expires_at").notNull(),
  blockedUntil: integer("blocked_until").notNull()
}, (t) => [index("idx_auth_rate_limits_expires").on(t.expiresAt)]);
var optimizerDefaults = sqliteTable("optimizer_defaults", {
  id: integer("id").primaryKey(),
  weights: text("weights").notNull()
});
var registrationDefaults = sqliteTable("registration_defaults", {
  id: integer("id").primaryKey(),
  openDays: integer("open_days").notNull().default(2),
  openTime: text("open_time").notNull().default("06:00"),
  closeDays: integer("close_days").notNull().default(1),
  closeTime: text("close_time").notNull().default("12:00")
});
var players = sqliteTable("players", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberNo: text("member_no").notNull(),
  name: text("name").notNull(),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  christinRanking: integer("christin_ranking"),
  crReviewedAt: text("cr_reviewed_at"),
  spouseNo: integer("spouse_no"),
  spouseMode: integer("spouse_mode"),
  age: integer("age"),
  birthYear: integer("birth_year"),
  email: text("email").notNull().default(""),
  emailVisible: integer("email_visible", { mode: "boolean" }).notNull().default(true),
  phoneVisible: integer("phone_visible", { mode: "boolean" }).notNull().default(true),
  phone: text("phone").notNull().default(""),
  phoneCountryCode: text("phone_country_code").notNull().default("+45"),
  gender: text("gender", { enum: ["M", "K"] }).notNull(),
  selfLevel: text("self_level", { enum: ["A", "AB", "B", "BC", "C", "Begynder"] }).notNull(),
  adminLevel: text("admin_level", { enum: ["A", "AB", "B", "C"] }),
  role: text("role", { enum: ["player", "admin"] }).notNull().default("player"),
  pinHash: text("pin_hash").notNull(),
  suspendedEventId: integer("suspended_event_id"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [
  uniqueIndex("idx_players_member_no").on(t.memberNo),
  check("players_cr_range", sql`${t.christinRanking} IS NULL OR (typeof(${t.christinRanking}) = 'integer' AND ${t.christinRanking} BETWEEN 1 AND 9)`)
]);
var sessions = sqliteTable("sessions", {
  mfaVersion: text("mfa_version"),
  tokenHash: text("token_hash").primaryKey(),
  playerId: integer("player_id").notNull(),
  expiresAt: text("expires_at").notNull(),
  lastSeenAt: text("last_seen_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [index("idx_sessions_player_id").on(t.playerId)]);
var pinResetTokens = sqliteTable("pin_reset_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  playerId: integer("player_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [index("idx_pin_reset_tokens_player").on(t.playerId), index("idx_pin_reset_tokens_expires").on(t.expiresAt)]);
var arrangements = sqliteTable("arrangements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  format: text("format", { enum: ["weekly", "new_year"] }).notNull()
}, (t) => [
  uniqueIndex("idx_arrangements_slug").on(t.slug),
  check("arrangements_format", sql`${t.format} IN ('weekly', 'new_year')`)
]);
var events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Custom SQL triggers enforce membership (SQLite cannot add a populated FK
  // column with a non-null default without rebuilding the existing table).
  arrangementId: integer("arrangement_id").notNull().default(1),
  formatConfig: text("format_config").notNull().default(""),
  date: text("date").notNull(),
  registrationOpensAt: text("registration_opens_at").notNull(),
  registrationClosesAt: text("registration_closes_at").notNull(),
  registrationScheduleCustom: integer("registration_schedule_custom", { mode: "boolean" }).notNull().default(false),
  status: text("status", { enum: ["draft", "published", "cancelled"] }).notNull().default("draft"),
  publishedAt: text("published_at"),
  planningInProgress: integer("planning_in_progress", { mode: "boolean" }).notNull().default(false),
  registrationOverride: text("registration_override", { enum: ["auto", "open", "closed"] }).notNull().default("auto"),
  importedKampplan: text("imported_kampplan").notNull().default(""),
  isTest: integer("is_test", { mode: "boolean" }).notNull().default(false),
  testActive: integer("test_active", { mode: "boolean" }).notNull().default(false),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [
  uniqueIndex("idx_events_arrangement_date").on(t.arrangementId, t.date),
  check("events_registration_override", sql`${t.registrationOverride} IN ('auto', 'open', 'closed')`)
]);
var signups = sqliteTable("signups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  playerId: integer("player_id").notNull(),
  availability: text("availability").notNull(),
  // NULL means simple participation; weekly preferences retain their numeric value.
  requestedHours: integer("requested_hours").default(1),
  signupOrder: integer("signup_order"),
  status: text("status", { enum: ["active", "waitlist", "cancelled"] }).notNull().default("active"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [
  uniqueIndex("idx_signups_event_player").on(t.eventId, t.playerId),
  index("idx_signups_event_status").on(t.eventId, t.status),
  uniqueIndex("idx_signups_event_order").on(t.eventId, t.signupOrder)
]);
var matchRequests = sqliteTable("match_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  creatorPlayerId: integer("creator_player_id").notNull(),
  invitedMemberNos: text("invited_member_nos").notNull(),
  acceptedPlayerIds: text("accepted_player_ids").notNull(),
  status: text("status", { enum: ["pending", "ready", "cancelled"] }).notNull().default("pending"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  completedAt: text("completed_at")
}, (t) => [index("idx_match_requests_event_status").on(t.eventId, t.status)]);
var matches = sqliteTable("matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  court: integer("court").notNull(),
  startTime: text("start_time").notNull(),
  playerIds: text("player_ids").notNull(),
  locked: integer("locked", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [index("idx_matches_event_time").on(t.eventId, t.startTime, t.court)]);
var substitutions = sqliteTable("substitutions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  matchId: integer("match_id").notNull(),
  outgoingPlayerId: integer("outgoing_player_id").notNull(),
  replacementPlayerId: integer("replacement_player_id"),
  status: text("status", { enum: ["searching", "unresolved", "replaced"] }).notNull().default("searching"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [
  uniqueIndex("idx_substitutions_match_outgoing").on(t.matchId, t.outgoingPlayerId),
  index("idx_substitutions_event_status").on(t.eventId, t.status)
]);
var optimizerJobs = sqliteTable("optimizer_jobs", {
  id: text("id").primaryKey(),
  eventId: integer("event_id").notNull(),
  status: text("status").notNull().default("queued"),
  snapshot: text("snapshot").notNull(),
  warning: text("warning").notNull().default(""),
  error: text("error").notNull().default(""),
  createdAt: text("created_at").notNull(),
  finishedAt: text("finished_at")
}, (t) => [uniqueIndex("idx_optimizer_jobs_active").on(t.eventId).where(sql`${t.status} IN ('queued','running')`)]);
var feedback = sqliteTable("feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  matchId: integer("match_id").notNull(),
  authorPlayerId: integer("author_player_id").notNull(),
  balance: text("balance", { enum: ["even", "uneven", "level_issue"] }).notNull(),
  subjectPlayerId: integer("subject_player_id"),
  direction: text("direction", { enum: ["stronger", "weaker"] }),
  comment: text("comment").notNull().default(""),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (t) => [uniqueIndex("idx_feedback_match_author").on(t.matchId, t.authorPlayerId)]);

// db/index.ts
function getDb() {
  return drizzle(getCloudflareContext().env.DB, { schema: schema_exports });
}

// lib/match-format.ts
var defaultTournamentTiming = { roundCount: 3, matchMinutes: 35, intervalMinutes: 5 };
function tournamentTiming(value = defaultTournamentTiming) {
  if (!value || typeof value !== "object") throw new Error("Angiv antal runder, spilletid og opvarmnings-/skiftetid.");
  const timing = value;
  if (!Number.isInteger(timing.roundCount) || timing.roundCount < 2 || timing.roundCount > 32 || !Number.isInteger(timing.matchMinutes) || timing.matchMinutes < 1 || timing.matchMinutes > 240 || !Number.isInteger(timing.intervalMinutes) || timing.intervalMinutes < 0 || timing.intervalMinutes > 60)
    throw new Error("V\xE6lg 2\u201332 runder, 1\u2013240 minutters spil og 0\u201360 minutters opvarmning/skift.");
  return { roundCount: timing.roundCount, matchMinutes: timing.matchMinutes, intervalMinutes: timing.intervalMinutes };
}
function matchFormat(value = "weekly", timing) {
  if (value === void 0 || value === "weekly") return { matchMinutes: 60, changeoverMinutes: 0, maxRestMinutes: 30, singlesAfter: "20:30", equalAllocation: false };
  if (value === "new_year") {
    const config = tournamentTiming(timing);
    return {
      matchMinutes: config.matchMinutes,
      changeoverMinutes: config.intervalMinutes,
      maxRestMinutes: config.matchMinutes + 2 * config.intervalMinutes,
      singlesAfter: null,
      equalAllocation: true
    };
  }
  throw new Error("Ukendt kampformat.");
}

// lib/optimizer.ts
var algorithmWeightDefaults = {
  FactorMatchDifference: 40,
  FactorSameTeamDifference: 15,
  FactorDistanceSameTeamA: 2,
  FactorSameTeamLastWeek: 20,
  FactorSameTeam3Weeks: 10,
  FactorOpponentLastWeek: 5,
  FactorOpponentThisWeek: 5,
  FactorDoubleSameSex: 5,
  FactorSingle: 10,
  Factor3OfAKind: 30,
  FactorAge: 0
};
var HISTORY_START = "2026-09-18";
var minutes = (time2) => {
  if (!/^\d{2}:\d{2}$/.test(time2)) throw new Error("Ugyldigt tidspunkt.");
  const [h, m] = time2.split(":").map(Number);
  if (h > 23 || m > 59) throw new Error("Ugyldigt tidspunkt.");
  return h * 60 + m;
};
var pairKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;
function spouseTogether(a, b) {
  return a.spouseMode === 2 && a.spouseNo === Number(b.memberNo) || b.spouseMode === 2 && b.spouseNo === Number(a.memberNo);
}
function spousePairs(input) {
  const pairs = /* @__PURE__ */ new Map();
  for (const a of input.players) {
    if (a.spouseNo == null) continue;
    const found = input.players.filter((b2) => Number(b2.memberNo) === a.spouseNo);
    if (found.length > 1) throw new Error("Partnerens medlemsnummer er ikke entydigt.");
    const b = found[0];
    if (!b) continue;
    const key = pairKey(a.id, b.id);
    pairs.set(key, { a, b, mode: Math.max(a.spouseMode, pairs.get(key)?.mode ?? 0) });
  }
  return [...pairs.values()];
}
function parseAlgorithmWeights(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("V\xE6gtene mangler.");
  return Object.fromEntries(Object.entries(algorithmWeightDefaults).map(([key, fallback]) => {
    const value = raw[key];
    const number = value === "" || value === void 0 ? fallback : value;
    if (typeof number !== "number" || !Number.isSafeInteger(number) || Math.abs(number) > 1e6)
      throw new Error(`${key} skal v\xE6re et heltal mellem -1000000 og 1000000.`);
    return [key, number];
  }));
}
function historyRelations(history) {
  const partners = /* @__PURE__ */ new Set(), lastPartners = /* @__PURE__ */ new Set(), lastOpponents = /* @__PURE__ */ new Set();
  history.forEach((round, index2) => round.matches.forEach((match) => {
    for (const team of [match.team1, match.team2]) {
      if (team.length === 2) {
        const key = pairKey(team[0], team[1]);
        partners.add(key);
        if (index2 === 0) lastPartners.add(key);
      }
    }
    if (index2 === 0) for (const a of match.team1) for (const b of match.team2) lastOpponents.add(pairKey(a, b));
  }));
  return { partners, lastPartners, lastOpponents };
}
function scoreMatch(match, input, plan = []) {
  const byId = new Map(input.players.map((p) => [p.id, p]));
  const a = match.team1.map((id) => byId.get(id)), b = match.team2.map((id) => byId.get(id));
  const sum = (team, key) => team.reduce((total, p) => total + (p[key] ?? 0), 0);
  const balanceDifference = Math.abs(sum(a, "cr") - sum(b, "cr"));
  const double = a.length === 2;
  const women = [...a, ...b].filter((p) => p.gender === "K").length;
  const mix = !double ? 5 : women === 2 ? 0 : women === 0 || women === 4 ? 1 : 2;
  const agePair = (team) => team.every((p) => p.age != null) ? Math.abs(team[0].age - team[1].age) : 0;
  const balanceAge = (double ? agePair(a) + agePair(b) : 0) + ([...a, ...b].every((p) => p.age != null) ? Math.abs(sum(a, "age") - sum(b, "age")) : 0);
  const relations = historyRelations(input.history);
  let sameTeamLastWeek = 0, sameTeam3Weeks = 0, opponentLastWeek = 0;
  for (const team of [a, b]) if (double) {
    const key = pairKey(team[0].id, team[1].id);
    sameTeamLastWeek += Number(relations.lastPartners.has(key));
    sameTeam3Weeks += Number(relations.partners.has(key));
  }
  for (const p of a) for (const q of b) opponentLastWeek += Number(relations.lastOpponents.has(pairKey(p.id, q.id)));
  const earlierOpponents = /* @__PURE__ */ new Set();
  for (const previous of plan) if (minutes(previous.startTime) < minutes(match.startTime) || minutes(previous.startTime) === minutes(match.startTime) && previous.court < match.court) {
    for (const p of previous.team1) for (const q of previous.team2) earlierOpponents.add(pairKey(p, q));
  }
  let opponentThisWeek = 0;
  for (const p of a) for (const q of b) opponentThisWeek += Number(earlierOpponents.has(pairKey(p.id, q.id)));
  const w = input.weights;
  const balanceSameTeamDifference = w.FactorSameTeamDifference * (double ? (spouseTogether(a[0], a[1]) ? 0 : Math.abs(a[0].cr - a[1].cr)) + (spouseTogether(b[0], b[1]) ? 0 : Math.abs(b[0].cr - b[1].cr)) : 0);
  const score = 100 - w.FactorMatchDifference * balanceDifference - w.FactorSameTeamLastWeek * sameTeamLastWeek - w.FactorSameTeam3Weeks * sameTeam3Weeks - w.FactorOpponentLastWeek * opponentLastWeek - w.FactorOpponentThisWeek * opponentThisWeek - (!double ? w.FactorSingle : women === 2 ? 0 : women === 0 || women === 4 ? w.FactorDoubleSameSex : w.Factor3OfAKind) - w.FactorAge * balanceAge - balanceSameTeamDifference;
  return { score, balanceDifference, balanceSameTeamDifference, balanceAge, mix, sameTeamLastWeek, sameTeam3Weeks, opponentLastWeek, opponentThisWeek };
}
function validateOptimizerInput(input) {
  matchFormat(input.format, input.tournamentTiming);
  if (input.equalMatchCount !== void 0 && (input.format !== "new_year" || ![2, 3].includes(input.equalMatchCount))) throw new Error("Ugyldig kampfordeling.");
  if (input.optimizerPriorities !== void 0) parseOptimizerPriorities(input.optimizerPriorities);
  parseForbiddenPairs(input.forbiddenMemberPairs ?? []);
  parseAlgorithmWeights(input.weights);
  if (input.players.length > 200) throw new Error("Der kan h\xF8jst beregnes for 200 spillere ad gangen.");
  if (input.format === "new_year") {
    const timing = tournamentTiming(input.tournamentTiming);
    const starts = [...new Set(input.slots.map((slot) => minutes(slot.startTime)))].sort((a, b) => a - b);
    if (starts.length !== timing.roundCount || starts.some((time2, index2) => index2 > 0 && time2 - starts[index2 - 1] !== timing.matchMinutes + timing.intervalMinutes) || starts.at(-1) + timing.matchMinutes >= 1440 || input.history.length)
      throw new Error("Turneringens runder skal f\xF8lge de angivne spilletider uden f\xE6lles historik.");
  }
  const ids = /* @__PURE__ */ new Set(), members = /* @__PURE__ */ new Set();
  for (const p of input.players) {
    if ((p.spouseNo != null || p.spouseMode != null) && (!Number.isSafeInteger(p.spouseNo) || p.spouseNo <= 0 || p.spouseNo === Number(p.memberNo) || ![1, 2].includes(p.spouseMode)))
      throw new Error("Ugyldig partnerbetingelse.");
    if (!Number.isSafeInteger(p.id) || ids.has(p.id) || members.has(p.memberNo)) throw new Error("Dubleret eller ugyldig spiller.");
    ids.add(p.id);
    members.add(p.memberNo);
    if (!Number.isInteger(p.cr) || p.cr < 1 || p.cr > 9) throw new Error(`Medlem ${p.memberNo} mangler en gyldig CR (1\u20139).`);
    if (!["M", "K"].includes(p.gender)) throw new Error(`Medlem ${p.memberNo} mangler k\xF8n.`);
    if (!Number.isInteger(p.requestedHours) || p.requestedHours < 1 || p.requestedHours > 3) throw new Error("Ugyldigt time\xF8nske.");
    if (input.format === "new_year" && (p.requestedHours !== Math.min(3, tournamentTiming(input.tournamentTiming).roundCount) || new Set(p.availability).size !== tournamentTiming(input.tournamentTiming).roundCount)) throw new Error("En turneringsdeltager skal v\xE6re til r\xE5dighed i alle runder.");
    if (!Number.isSafeInteger(p.signupOrder) || p.signupOrder < 1 || !["active", "waitlist"].includes(p.status)) throw new Error("Ugyldig tilmeldingsr\xE6kkef\xF8lge eller status.");
    if (!Array.isArray(p.availability) || p.availability.some((t) => !input.slots.some((s) => s.startTime === t))) throw new Error(`Medlem ${p.memberNo} har spille\xF8nsker uden for de aktuelle spilletider. Opdat\xE9r tilmeldingen.`);
    if (p.age != null && (!Number.isInteger(p.age) || p.age < 0 || p.age > 120))
      throw new Error("Alder skal v\xE6re ukendt eller et heltal fra 0 til 120.");
  }
  for (const slot of input.slots) minutes(slot.startTime);
}
function validateProposal(raw, input, options = {}) {
  if (options.manualEdit) input = manualPlanInput(raw, input);
  validateOptimizerInput(input);
  const format = matchFormat(input.format, input.tournamentTiming);
  const occupiedMinutes = format.matchMinutes + format.changeoverMinutes;
  if (!Array.isArray(raw) || raw.length > input.slots.length) throw new Error("Ugyldigt antal kampe.");
  const people = new Map(input.players.map((p) => [p.id, p]));
  const usage = /* @__PURE__ */ new Map(), courtUsage = /* @__PURE__ */ new Map();
  const partners = /* @__PURE__ */ new Set();
  const result = [];
  for (const row of raw) {
    if (!row || !Array.isArray(row.team1) || !Array.isArray(row.team2) || ![1, 2].includes(row.team1.length) || row.team1.length !== row.team2.length)
      throw new Error("En kamp skal v\xE6re to mod to eller \xE9n mod \xE9n.");
    if (!input.slots.some((s) => s.court === row.court && s.startTime === row.startTime)) throw new Error("Banen er ikke til r\xE5dighed p\xE5 dette tidspunkt.");
    const ids = [...row.team1, ...row.team2];
    if (new Set(ids).size !== ids.length || ids.some((id) => !people.has(id))) throw new Error("En spiller mangler tilmelding eller optr\xE6der flere gange i samme kamp.");
    const players2 = ids.map((id) => people.get(id));
    for (const a of players2) for (const b of players2)
      if (!spouseTogether(a, b) && Math.abs(a.cr - b.cr) > 3) throw new Error("CR-forskellen i en kamp er st\xF8rre end 3.");
    if ((input.forbiddenMemberPairs ?? []).some((pair) => pair.every((no) => players2.some((p) => p.memberNo === no)))) throw new Error("Kampen indeholder en forbudt spillerkombination.");
    if (ids.length === 4) for (const team of [row.team1, row.team2]) {
      const [a, b] = team.map((id) => people.get(id));
      if (!options.manualEdit && !spouseTogether(a, b) && Math.min(a.cr, b.cr) <= 4 && Math.abs(a.cr - b.cr) > input.weights.FactorDistanceSameTeamA)
        throw new Error("CR-forskellen mellem makkere overskrider FactorDistanceSameTeamA.");
    }
    if (ids.length === 4 && players2.filter((p) => p.gender === "K").length === 2 && people.get(row.team1[0]).gender === people.get(row.team1[1]).gender)
      throw new Error("Mixed double kr\xE6ver \xE9n mand og \xE9n kvinde p\xE5 hvert hold.");
    const start = minutes(row.startTime);
    if (ids.length === 2 && (format.singlesAfter === null || start < minutes(format.singlesAfter))) throw new Error(format.singlesAfter === null ? "Turneringen tillader kun double." : `Single er f\xF8rst tilladt fra kl. ${format.singlesAfter}.`);
    const courtTimes = courtUsage.get(row.court) ?? [];
    if (courtTimes.some((t) => Math.abs(t - start) < occupiedMinutes)) throw new Error("To kampe overlapper p\xE5 samme bane eller mangler skiftetid.");
    courtUsage.set(row.court, [...courtTimes, start]);
    for (const p of players2) {
      if (!p.availability.includes(row.startTime)) throw new Error(`Medlem ${p.memberNo} kan ikke spille p\xE5 tidspunktet.`);
      const times = usage.get(p.id) ?? [];
      if (times.some((t) => Math.abs(t - start) < occupiedMinutes)) throw new Error(`Medlem ${p.memberNo} har overlappende kampe eller mangler skiftetid.`);
      if (times.length >= p.requestedHours) throw new Error(`Medlem ${p.memberNo} f\xE5r flere timer end \xF8nsket.`);
      usage.set(p.id, [...times, start]);
    }
    result.push({ court: row.court, startTime: row.startTime, team1: [...row.team1], team2: [...row.team2] });
  }
  const key = (m) => `${m.court}/${m.startTime}/${[m.team1.slice().sort((a, b) => a - b).join(","), m.team2.slice().sort((a, b) => a - b).join(",")].sort().join("/")}`;
  for (const locked of input.locked) if (!result.some((m) => key(m) === key(locked))) throw new Error("En l\xE5st kamp er \xE6ndret eller mangler.");
  for (const match of result) for (const team of [match.team1, match.team2]) if (team.length === 2) {
    const [a, b] = team.map((id) => people.get(id));
    const key2 = pairKey(a.id, b.id);
    if (!spouseTogether(a, b) && partners.has(key2))
      throw new Error(`Medlem ${a.memberNo} og ${b.memberNo} m\xE5 kun v\xE6re makkere \xE9n gang i kampplanen.`);
    partners.add(key2);
  }
  if (!options.partial) for (const { a, b, mode } of spousePairs(input)) {
    const aTimes = (usage.get(a.id) ?? []).slice().sort((x, y) => x - y);
    const bTimes = (usage.get(b.id) ?? []).slice().sort((x, y) => x - y);
    const tolerance = mode === 1 ? 30 : 0;
    if (aTimes.length !== bTimes.length || aTimes.some((time2, index2) => Math.abs(time2 - bTimes[index2]) > tolerance))
      throw new Error(`Medlem ${a.memberNo} og ${b.memberNo} skal spille samtidigt${mode === 1 ? " med h\xF8jst 30 minutters forskydning" : ""}.`);
    if (mode === 2 && result.some((m) => [m.team1, m.team2].some((team) => team.includes(a.id) !== team.includes(b.id))))
      throw new Error(`Medlem ${a.memberNo} og ${b.memberNo} skal spille sammen p\xE5 samme hold.`);
  }
  if (!options.partial) for (const [id, times] of usage) {
    times.sort((a, b) => a - b);
    if (times.some((time2, i) => i > 0 && time2 - times[i - 1] > format.matchMinutes + format.maxRestMinutes))
      throw new Error(`Medlem ${people.get(id).memberNo} har mere end ${format.maxRestMinutes} minutters pause mellem kampe.`);
  }
  if (!options.partial && format.equalAllocation && input.players.length) {
    const counts = input.players.map((p) => (usage.get(p.id) ?? []).length);
    if (![2, 3].includes(counts[0]) || counts.some((count2) => count2 !== counts[0]) || input.equalMatchCount !== void 0 && counts[0] !== input.equalMatchCount)
      throw new Error("Alle tilmeldte skal have pr\xE6cis tre eller pr\xE6cis to kampe.");
  }
  return result.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.court - b.court);
}
function manualPlanInput(raw, input) {
  const ids = new Set(Array.isArray(raw) ? raw.flatMap((m) => m && Array.isArray(m.team1) && Array.isArray(m.team2) ? [...m.team1, ...m.team2] : []) : []);
  return { ...input, players: input.players.filter((p) => !p.manualCandidate || ids.has(p.id)) };
}

// lib/court-order.ts
var defaultCourtOrder = { whole: [4, 3, 2, 1], half: [5, 6, 7] };
function parseCourtOrder(raw) {
  if (!raw || typeof raw !== "object") throw new Error("Baner\xE6kkef\xF8lgerne mangler.");
  const result = {};
  for (const key of ["whole", "half"]) {
    const value = raw[key];
    const order = typeof value === "string" ? value.trim() ? value.split(",").map((s) => Number(s.trim())) : [] : value;
    if (!Array.isArray(order) || new Set(order).size !== order.length || order.some((n) => !Number.isSafeInteger(n) || n <= 0))
      throw new Error(`${key === "whole" ? "Hele timer r\xE6kkef\xF8lge" : "Halve timer r\xE6kkef\xF8lge"} skal v\xE6re forskellige positive banenumre, adskilt med komma.`);
    result[key] = [...order];
  }
  if (!result.whole.length && !result.half.length) throw new Error("Angiv mindst \xE9n bane.");
  return result;
}

// lib/play-schedule.ts
var defaultPlayTimes = { whole: ["18:00", "19:00", "20:00", "21:00"], half: ["18:30", "19:30", "20:30"] };
function parsePlayTimes(raw) {
  if (!raw || typeof raw !== "object") throw new Error("Spilletiderne mangler.");
  const result = {};
  for (const key of ["whole", "half"]) {
    const value = raw[key];
    const times = typeof value === "string" ? value.trim() ? value.split(",").map((s) => s.trim()) : [] : value;
    const pattern = key === "whole" ? /^([01]\d|2[0-3]):00$/ : /^([01]\d|2[0-3]):30$/;
    if (!Array.isArray(times) || times.some((t) => typeof t !== "string" || !pattern.test(t)) || new Set(times).size !== times.length)
      throw new Error(`${key === "whole" ? "Hele timer tider" : "Halve timer tider"} skal v\xE6re forskellige tider i formatet ${key === "whole" ? "18:00" : "18:30"}, adskilt med komma.`);
    result[key] = [...times].sort();
  }
  if (!result.whole.length && !result.half.length) throw new Error("Angiv mindst \xE9n starttid.");
  return result;
}
function buildPlaySchedule(courtOrder, playTimes) {
  const timeGroups = { whole: courtOrder.whole.length ? playTimes.whole : [], half: courtOrder.half.length ? playTimes.half : [] };
  const slots = ["whole", "half"].flatMap((key) => timeGroups[key].flatMap((startTime) => courtOrder[key].map((court) => ({ startTime, court }))));
  if (!slots.length) throw new Error("Angiv b\xE5de baner og starttider for mindst \xE9n gruppe.");
  if (slots.length > 32) throw new Error("Der kan h\xF8jst v\xE6re 32 kombinationer af bane og starttid.");
  return { courtOrder, playTimes, timeGroups, times: [...timeGroups.whole, ...timeGroups.half].sort(), slots };
}

// lib/optimizer-defaults-server.ts
async function loadPlaySchedule() {
  const [stored] = await getDb().select().from(optimizerDefaults).where(eq(optimizerDefaults.id, 1)).limit(1);
  const settings = stored ? JSON.parse(stored.weights) : {};
  return buildPlaySchedule(parseCourtOrder(settings.courtOrder ?? defaultCourtOrder), parsePlayTimes(settings.playTimes ?? defaultPlayTimes));
}
async function loadOptimizerDefaults() {
  const [stored] = await getDb().select().from(optimizerDefaults).where(eq(optimizerDefaults.id, 1)).limit(1);
  return parseAlgorithmWeights(stored ? JSON.parse(stored.weights) : {});
}
async function loadEventOptimizerWeights(eventId) {
  const [stored] = await getDb().select().from(optimizerDefaults).where(eq(optimizerDefaults.id, 1)).limit(1);
  const settings = stored ? JSON.parse(stored.weights) : {};
  return parseAlgorithmWeights(settings.eventOptimizerWeights?.[String(eventId)] ?? settings);
}
async function loadOptimizerResources() {
  const [stored] = await getDb().select().from(optimizerDefaults).where(eq(optimizerDefaults.id, 1)).limit(1);
  return parseOptimizerResources((stored ? JSON.parse(stored.weights).optimizerResources : void 0) ?? defaultOptimizerResources);
}
async function loadOptimizerPriorities() {
  const [stored] = await getDb().select().from(optimizerDefaults).where(eq(optimizerDefaults.id, 1)).limit(1);
  return parseOptimizerPriorities((stored ? JSON.parse(stored.weights).optimizerPriorities : void 0) ?? defaultOptimizerPriorities);
}
async function loadForbiddenPairs() {
  const { DB } = getCloudflareContext().env;
  const { results } = await DB.prepare("SELECT member_a, member_b FROM forbidden_pairs ORDER BY member_a, member_b").all();
  return parseForbiddenPairs(results.map((row) => [row.member_a, row.member_b]));
}
async function saveForbiddenPairs(pairs) {
  const { DB } = getCloudflareContext().env;
  await DB.batch([
    DB.prepare("DELETE FROM forbidden_pairs"),
    ...pairs.map(([a, b]) => DB.prepare("INSERT INTO forbidden_pairs(member_a,member_b) VALUES(?,?)").bind(a, b))
  ]);
}

// lib/optimizer-settings.ts
var optimizerHelp = {
  FactorMatchDifference: "Fradrag for forskellen mellem de to holds samlede CR. H\xF8jere v\xE6rdi foretr\xE6kker mere j\xE6vnbyrdige hold.",
  FactorSameTeamDifference: "Fradrag for CR-forskellen mellem de to makkere p\xE5 hvert hold. G\xE6lder kun double. V\xE6rdien 0 sl\xE5r fradraget fra.",
  FactorDistanceSameTeamA: "Maksimal CR-forskel mellem makkere, n\xE5r mindst \xE9n har CR 1\u20134. Angiv et heltal. Standardv\xE6rdien er 2. Dette er en fast regel, ikke et fradrag i score.",
  FactorSameTeamLastWeek: "Fradrag for hvert makkerpar, der ogs\xE5 spillede sammen i seneste afholdte runde.",
  FactorSameTeam3Weeks: "Fradrag for hvert makkerpar, der spillede sammen i en af de seneste tre afholdte runder. Kan l\xE6gges oven i fradraget for seneste runde.",
  FactorOpponentLastWeek: "Fradrag for hvert par modstandere, der ogs\xE5 m\xF8dtes i seneste afholdte runde.",
  FactorOpponentThisWeek: "Fradrag for hvert ekstra m\xF8de mellem de samme to modstandere i denne kampplan. F\xF8rste m\xF8de er uden fradrag. Standardv\xE6rdien er 5; 0 sl\xE5r fradraget fra. G\xE6lder b\xE5de single og double.",
  FactorDoubleSameSex: "Fradrag for en double med fire spillere af samme k\xF8n.",
  FactorSingle: "Fradrag for en single, uanset spillernes k\xF8n.",
  Factor3OfAKind: "Fradrag for en double med tre spillere af samme k\xF8n.",
  FactorAge: "Fradrag for aldersforskelle mellem makkere, n\xE5r begge aldre kendes, og mellem holdenes samlede alder, n\xE5r alle aldre i kampen kendes. Manglende f\xF8dsels\xE5r stopper ikke beregningen. V\xE6rdien 0 sl\xE5r fradraget fra."
};

// lib/credentials.ts
var hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
function unhex(value) {
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function sha256(value) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
async function hashToken(value) {
  return sha256(value);
}
async function hashPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1e5 }, key, 256);
  return `${hex(salt)}:${hex(new Uint8Array(bits))}`;
}
async function verifyPin(pin, stored) {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const actual = hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(salt), iterations: 1e5 }, key, 256)));
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// lib/security-events.ts
async function recordSecurityEvent(kind, total = 1, role) {
  try {
    const db2 = getCloudflareContext().env.DB;
    const now = Math.floor(Date.now() / 1e3), bucket = Math.floor(now / 900) * 900;
    const queries = [db2.prepare("INSERT INTO security_counters(bucket,kind,total) VALUES(?,?,?) ON CONFLICT(bucket,kind) DO UPDATE SET total=total+excluded.total").bind(bucket, kind, total)];
    if (role) queries.push(db2.prepare("INSERT INTO security_role_events(id,occurred_at,actor_id,target_id,new_role) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(), now, role.actorId, role.targetId, role.newRole));
    await db2.batch(queries);
  } catch {
    console.error(JSON.stringify({ event: "security_record_failed", kind }));
  }
}

// lib/auth-rate-limit.ts
var rules = {
  mfa: { ip: { limit: 50, window: 900, delayAfter: 50, delay: 0 }, account: { limit: 12, window: 900, delayAfter: 5, delay: 30 } },
  login: { ip: { limit: 50, window: 900, delayAfter: 50, delay: 0 }, account: { limit: 12, window: 900, delayAfter: 5, delay: 30 } },
  request_pin_reset: { ip: { limit: 20, window: 3600, delayAfter: 20, delay: 0 }, account: { limit: 3, window: 3600, delayAfter: 3, delay: 0 } },
  reset_pin: { ip: { limit: 30, window: 900, delayAfter: 30, delay: 0 } }
};
async function consume(db2, key, rule, now) {
  const { limit, window, delayAfter, delay } = rule;
  const row = await db2.prepare(`INSERT INTO auth_rate_limits (key, attempts, expires_at, blocked_until)
    VALUES (?, 1, ?, 0)
    ON CONFLICT(key) DO UPDATE SET
      attempts = CASE WHEN expires_at <= ? THEN 1 ELSE attempts + 1 END,
      blocked_until = CASE WHEN expires_at <= ? THEN 0
        WHEN attempts + 1 >= ? THEN expires_at
        WHEN attempts + 1 >= ? THEN MIN(expires_at, ? + ? * (1 << MIN(10, attempts + 1 - ?))) ELSE 0 END,
      expires_at = CASE WHEN expires_at <= ? THEN ? ELSE expires_at END
    WHERE expires_at <= ? OR (blocked_until <= ? AND attempts < ?)
    RETURNING key`).bind(
    key,
    now + window,
    now,
    now,
    limit,
    delayAfter,
    now,
    delay,
    delayAfter,
    now,
    now + window,
    now,
    now,
    limit
  ).first();
  if (row) return 0;
  const blocked = await db2.prepare("SELECT blocked_until, expires_at FROM auth_rate_limits WHERE key=?").bind(key).first();
  return Math.max(1, (blocked?.blocked_until || blocked?.expires_at || now + window) - now);
}
async function authRateLimit(request, action, memberNo = "") {
  const db2 = getCloudflareContext().env.DB;
  const now = Math.floor(Date.now() / 1e3);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rule = rules[action];
  await db2.prepare("DELETE FROM auth_rate_limits WHERE key IN (SELECT key FROM auth_rate_limits WHERE expires_at <= ? LIMIT 100)").bind(now).run();
  let retry = await consume(db2, await sha256(`${action}:ip:${ip}`), rule.ip, now);
  if (!retry && rule.account) retry = await consume(db2, await sha256(`${action}:account:${memberNo.trim()}`), rule.account, now);
  if (retry) await recordSecurityEvent("auth_limited");
  return retry ? Response.json({ error: `For mange fors\xF8g. Pr\xF8v igen om ${retry} sekunder.` }, {
    status: 429,
    headers: { "Retry-After": String(retry), "Cache-Control": "no-store" }
  }) : null;
}

// lib/superadmin.ts
function superAdminPlayerId() {
  const env = getCloudflareContext().env;
  const value = String(env.SUPERADMIN_PLAYER_ID ?? "");
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}
function isSuperAdmin(user) {
  return !!user && user.role === "admin" && user.id === superAdminPlayerId();
}

// lib/privacy-text.ts
var PRIVACY_VERSION = "2026-10-16-v1";
var CONSENT_VERSION = "2026-10-11-v1";
var CONSENT_TEXT = "Ja tak, jeg vil modtage nyhedsmails fra \xC5ben Bane Aften om kommende spilleaftener og aktiviteter.";
var CONSENT_HELP = "Frivilligt. Vi tilstr\xE6ber h\xF8jst \xE9n nyhedsmail om m\xE5neden. Du kan straks afmelde eller pause i 30 d\xF8gn via din profil eller links i mailen. Tilmelding og servicemails fungerer uden nyhedsbrev.";
var privacySections = [
  ["Ansvar og kontakt", "Ansvarlig kontakt: administrator Christin Hytoft Sommer, aabenbaneaften@hik.dk. Den juridiske dataansvarliges identitet, adresse og forholdet til HIK skal bekr\xE6ftes af ejeren f\xF8r offentligg\xF8relse af denne information."],
  ["Oplysninger og form\xE5l", "Vi bruger medlemsnummer, navn, e-mail, k\xF8n, selvvalgt niveau og en beskyttet PIN-kode til adgang, tilmelding og kampfordeling. Disse felter er n\xF8dvendige i appen. Telefon og f\xF8dsels\xE5r er frivillige. Vi behandler ogs\xE5 administratorvurderet niveau, eventuelle makkerrelationer, spille\xF8nsker, venteliste, kampe, afbud, udskiftninger og feedback. Seneste brug, login, informationskvitteringer og nyhedsbrevsvalg registreres til drift og dokumentation."],
  ["Grundlag", "Profil og tilmelding behandles for at levere den aftalte aktivitet (artikel 6, stk. 1, litra b). Sikkerhed, relevant aktivitetshistorik og administrativ opf\xF8lgning baseres p\xE5 legitime interesser (litra f); ejeren skal dokumentere interesseafvejningen. Nyhedsmails kr\xE6ver s\xE6rskilt frivilligt samtykke (litra a). Kvittering for l\xE6st information er ikke samtykke til markedsf\xF8ring eller til al behandling."],
  ["Adgang og leverand\xF8rer", "Administratorer har adgang til medlemsoplysninger. Kontaktoplysninger i kampplaner f\xF8lger profilens valg om synlighed. Navne kan forekomme i offentliggjorte kampplaner; ejeren skal afklare grundlaget og den \xF8nskede adgang til disse. App og database bruger Cloudflare Workers/D1. Servicemails og nyhedsmails sendes via Resend. Kampberegning bruger projektets beregningstjeneste. Databehandleraftaler, konkrete lagringslande, underleverand\xF8rer og eventuelle overf\xF8rselsgrundlag er endnu ikke verificeret og skal afklares af ejeren."],
  ["Opbevaring", "Efter 24 m\xE5neders dokumenteret inaktivitet vises en opgave til manuel vurdering. Dette er en valgt arbejdsgang, ikke en lovbestemt slettefrist. Ukendt historisk aktivitet f\xE5r teknisk standarddato 25. september 2026 og markeres s\xE6rskilt som ukendt. Nye profiler f\xE5r oprettelsestidspunktet. Brug af appen som indlogget t\xE6ller som aktivitet; en efterladt fane t\xE6ller ikke i sig selv. Historik og relationer vurderes inden sletning; der slettes ikke automatisk. Ejeren skal fastl\xE6gge konkrete bevaringsfrister for historik, samtykkedokumentation, logs, mail og backups."],
  ["Backups og sletning", "Backups kan indeholde personoplysninger og skal have begr\xE6nset adgang og rotation. Ved gendannelse skal senere sletninger og nyhedsbrevsvalg genanvendes f\xF8r gen\xE5bning. Ved kontrolleret profillukning erstattes navnet med NN og profilens interne ID. Kontaktoplysninger og login fjernes, mens spillehistorik og revisionsrelationer bevares. Det oprindelige medlemsnummer frigives og erstattes af closed- efterfulgt af profilens ID. Ved senere oprettelse med samme medlemsnummer oprettes en ny profil uden den gamle profils historik eller samtykker. Matchende fulde navne i importerede kampplaner erstattes; fritekst og eksterne arkiver kr\xE6ver s\xE6rskilt gennemgang. Dette er pseudonymisering, ikke irreversibel anonymisering, fordi historiske relationer fortsat kan forbindes med personen."],
  ["Dine rettigheder", "Kontakt aabenbaneaften@hik.dk om indsigt, rettelse, sletning, begr\xE6nsning, indsigelse eller dataportabilitet, hvor betingelserne er opfyldt. Samtykke til nyhedsmails kan tr\xE6kkes tilbage uden at p\xE5virke tidligere lovlig behandling. Du kan klage til Datatilsynet. Sletteanmodninger vurderes konkret og beh\xF8ver ikke afvente inaktivitetsfristen."]
];
var cookieSections = [
  ["Administrator-2FA", "Administratorer bruger en authenticator-app. TOTP-hemmeligheder gemmes krypteret, og gendannelseskoder gemmes som hashes. aaben_bane_mfa er en n\xF8dvendig HttpOnly-cookie til et loginfors\xF8g p\xE5 h\xF8jst 10 minutter. Hvis du v\xE6lger Husk denne enhed, bruges aaben_bane_trusted i h\xF8jst 14 dage; serveren gemmer kun et hash af tokenet og dets udl\xF8b. Begge cookies er SameSite=Strict og Secure i produktion. Perioden forl\xE6nges ikke ved brug. Profilen giver mulighed for at glemme alle huskede enheder. PIN- og 2FA-\xE6ndringer tilbagekalder browsergodkendelserne."],
  ["Login", "aaben_bane_session er en n\xF8dvendig f\xF8rstepartscookie. Spillere logges ud efter 30 minutters inaktivitet og senest 8 timer efter login. Administratorer logges ud efter 15 minutters inaktivitet og senest 4 timer efter login. Cookien er HttpOnly, SameSite=Lax og Secure i produktion. Serveren gemmer kun et hash af sessionstokenet samt tidspunkter for oprettelse, seneste aktivitet og udl\xF8b. Automatisk opdatering i baggrunden forl\xE6nger ikke sessionen. Logout fjerner cookien og den aktuelle session; du kan ogs\xE5 logge ud p\xE5 alle enheder fra profilen."],
  ["Browserlagring", "Den gennemg\xE5ede app tilf\xF8jer ikke analyse- eller annoncecookies. Installation p\xE5 hjemmesk\xE6rmen anvender browserens appfunktioner og lokal cache af almindelige ressourcer. Der er ikke tilf\xF8jet tracking eller et generelt cookie-acceptbanner. Hostingens eventuelle ekstra cookies skal verificeres p\xE5 det offentlige dom\xE6ne ved udgivelse."],
  ["Personlige links", "Nyhedsbrevslinks giver adgang til at bekr\xE6fte afmelding eller pause uden login. \xC5bning \xE6ndrer intet. Linkets hemmelighed sendes f\xF8rst til serveren ved din aktive bekr\xE6ftelse; del ikke linket med andre."]
];

// lib/privacy-service.ts
var stamp = () => (/* @__PURE__ */ new Date()).toISOString();
var uuid = () => crypto.randomUUID();
var privacyDb = () => getCloudflareContext().env.DB;
var statement = (q, ...v) => privacyDb().prepare(q).bind(...v);
var one = (q, ...v) => statement(q, ...v).first();
async function ensureDocuments() {
  const documents = [["privacy", PRIVACY_VERSION, privacySections], ["cookies", PRIVACY_VERSION, cookieSections], ["newsletter", CONSENT_VERSION, [CONSENT_TEXT, CONSENT_HELP]]];
  for (const [type, version, sections] of documents) {
    const content = JSON.stringify(sections), hash = await sha256(content);
    await statement("INSERT OR IGNORE INTO privacy_documents VALUES(?,?,?,?,?)", type, version, content, hash, stamp()).run();
    const old = await one("SELECT content_hash FROM privacy_documents WHERE document_type=? AND version=?", type, version);
    if (old.content_hash !== hash) throw Error("\xC6ndret information kr\xE6ver en ny dokumentversion.");
  }
}
async function activity(id, type) {
  await statement("UPDATE profile_privacy SET last_active_at=?,activity_known=1,activity_type=? WHERE player_id=? AND closed_at IS NULL", stamp(), type, id).run();
}
async function closed(id) {
  return !!(await one("SELECT closed_at FROM profile_privacy WHERE player_id=?", id))?.closed_at;
}
function ackStatements(id, source, byMember = false) {
  return ["privacy", "cookies"].map((type) => statement(`INSERT OR IGNORE INTO privacy_acknowledgements SELECT ${byMember ? "id" : "?"},?,?,?,? ${byMember ? "FROM players WHERE member_no=?" : ""}`, ...byMember ? [type, PRIVACY_VERSION, stamp(), source, id] : [id, type, PRIVACY_VERSION, stamp(), source]));
}
async function registerWithPrivacy(query2, memberNo, consent) {
  if (/^closed-/i.test(memberNo)) throw Error("Dette medlemsnummer er reserveret til lukkede profiler.");
  await ensureDocuments();
  const now = stamp(), eventId = uuid();
  const batch = [statement(query2.sql, ...query2.params), ...ackStatements(memberNo, "registration", true)];
  if (consent) batch.push(
    statement("INSERT INTO newsletter_events SELECT ?,id,email,'subscribe',?,'registration',?,?,? FROM players WHERE member_no=?", eventId, now, CONSENT_VERSION, CONSENT_TEXT, CONSENT_HELP, memberNo),
    statement("INSERT INTO newsletter_preferences SELECT id,'subscribed',NULL,?,?,? FROM players WHERE member_no=?", uuid(), eventId, now, memberNo)
  );
  await privacyDb().batch(batch);
}

// lib/privacy-request.ts
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const mediaType = (request.headers.get("content-type") ?? "").split(";", 1)[0].trim().toLowerCase();
  return (!origin || origin === new URL(request.url).origin) && (!site || site === "same-origin") && mediaType === "application/json";
}

// app/api/app/route.ts
import { and as and7, asc as asc4, count, desc as desc2, eq as eq8, gt, ne as ne3, sql as sql6 } from "drizzle-orm";
import { NextResponse } from "next/server.js";

// lib/auth.ts
import { and, eq as eq2, not, sql as sql2 } from "drizzle-orm";

// lib/session-policy.ts
function sessionPolicy(role) {
  return role === "admin" ? { idleMs: 15 * 6e4, absoluteMs: 4 * 60 * 6e4 } : { idleMs: 30 * 6e4, absoluteMs: 8 * 60 * 6e4 };
}

// lib/admin-mfa.ts
import { cookies } from "next/headers.js";

// lib/totp.ts
var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(bytes) {
  let value = 0, bits = 0, result = "";
  for (const byte of bytes) {
    value = value << 8 | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[value >>> bits & 31];
    }
  }
  if (bits) result += alphabet[value << 5 - bits & 31];
  return result;
}
function decode(secret) {
  let value = 0, bits = 0;
  const bytes = [];
  for (const char of secret) {
    const n = alphabet.indexOf(char);
    if (n < 0) throw Error("Invalid TOTP secret");
    value = value << 5 | n;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push(value >>> bits & 255);
    }
  }
  return new Uint8Array(bytes);
}
async function totp(secret, step, digits = 6) {
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(step));
  const key = await crypto.subtle.importKey("raw", decode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const hash = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = hash[hash.length - 1] & 15;
  return String((new DataView(hash.buffer).getUint32(offset) & 2147483647) % 10 ** digits).padStart(digits, "0");
}
async function matchTotp(secret, code, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / 3e4);
  for (const candidate of [step, step - 1, step + 1]) if (await totp(secret, candidate) === code) return candidate;
  return null;
}

// lib/admin-mfa.ts
var CHALLENGE = "aaben_bane_mfa";
var TRUST = "aaben_bane_trusted";
var challengeMs = 10 * 6e4;
var trustMs = 14 * 864e5;
var db = () => getCloudflareContext().env.DB;
var query = (sql7, ...args) => db().prepare(sql7).bind(...args);
var random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
var cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/" };
var MfaError = class extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
};
var mfaCredential = (id) => query("SELECT * FROM admin_mfa WHERE player_id=?", id).first();
async function encryptionKey() {
  const raw = getCloudflareContext().env.MFA_ENCRYPTION_KEY;
  if (!raw || !/^[a-f0-9]{64}$/i.test(raw)) throw new MfaError("2FA er ikke konfigureret p\xE5 serveren. Kontakt driftsansvarlig.", 503);
  return crypto.subtle.importKey("raw", Uint8Array.from(raw.match(/../g), (s) => parseInt(s, 16)), "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(secret, id) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(`admin-mfa:${id}`) }, await encryptionKey(), new TextEncoder().encode(secret));
  return `${hex(iv)}.${hex(new Uint8Array(data))}`;
}
async function unseal(value, id) {
  const [iv, data] = value.split(".").map((part) => Uint8Array.from(part.match(/../g), (s) => parseInt(s, 16)));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(`admin-mfa:${id}`) }, await encryptionKey(), data));
}
async function clearMfaChallenge() {
  const jar = await cookies(), token = jar.get(CHALLENGE)?.value;
  if (token) await query("DELETE FROM mfa_challenges WHERE token_hash=?", await sha256(token)).run();
  jar.delete(CHALLENGE);
}
async function forgetTrustedDevices(id) {
  await query("DELETE FROM trusted_devices WHERE player_id=?", id).run();
  (await cookies()).delete(TRUST);
}
async function trustedMfaVersion(id) {
  const token = (await cookies()).get(TRUST)?.value;
  if (!token) return null;
  const row = await query("SELECT d.mfa_version FROM trusted_devices d JOIN admin_mfa m ON m.player_id=d.player_id AND m.version=d.mfa_version WHERE d.token_hash=? AND d.player_id=? AND d.expires_at>?", await sha256(token), id, Date.now()).first();
  return row?.mfa_version ?? null;
}
async function beginMfa(player, replace = false) {
  await encryptionKey();
  await clearMfaChallenge();
  const credential = await mfaCredential(player.id);
  const secret = !credential || replace ? base32(crypto.getRandomValues(new Uint8Array(20))) : null;
  const token = random(), expires = Date.now() + challengeMs;
  await db().batch([
    query("DELETE FROM mfa_challenges WHERE expires_at<=?", Date.now()),
    query("DELETE FROM trusted_devices WHERE expires_at<=?", Date.now()),
    query("INSERT INTO mfa_challenges(token_hash,player_id,pin_hash,expected_version,secret,expires_at) VALUES(?,?,?,?,?,?)", await sha256(token), player.id, player.pinHash, credential?.version ?? null, secret ? await seal(secret, player.id) : null, expires)
  ]);
  (await cookies()).set(CHALLENGE, token, { ...cookieOptions, expires: new Date(expires) });
  if (!secret) return { authenticated: false, mfa: { stage: "verify" } };
  const issuer = "\xC5ben Bane Aften";
  const uri = `otpauth://totp/${encodeURIComponent(`${issuer}:${player.memberNo}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  return { authenticated: false, mfa: { stage: "setup", secret, uri } };
}
var guardChanges = () => query("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('2FA state changed') END");
async function proofStatements(id, credential, code) {
  const step = await matchTotp(await unseal(credential.secret, id), code);
  if (step !== null && step > credential.last_step) return [query("UPDATE admin_mfa SET last_step=? WHERE player_id=? AND version=? AND last_step<?", step, id, credential.version, step), guardChanges()];
  const normalized = code.replace(/[-\s]/g, "").toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(normalized)) throw new MfaError("Koden er forkert eller allerede brugt. Vent p\xE5 en ny kode, og pr\xF8v igen.");
  const hash = await sha256(normalized), hashes = JSON.parse(credential.recovery_hashes);
  if (!hashes.includes(hash)) throw new MfaError("Gendannelseskoden er forkert eller allerede brugt.");
  return [query("UPDATE admin_mfa SET recovery_hashes=? WHERE player_id=? AND version=? AND recovery_hashes=?", JSON.stringify(hashes.filter((h) => h !== hash)), id, credential.version, credential.recovery_hashes), guardChanges(), query("DELETE FROM trusted_devices WHERE player_id=?", id)];
}
async function verifyCurrentMfa(request, id, code) {
  const limited = await authRateLimit(request, "mfa", String(id));
  if (limited) return limited;
  const credential = await mfaCredential(id);
  if (!credential) throw new MfaError("2FA er ikke aktiveret.");
  await db().batch(await proofStatements(id, credential, code));
  return null;
}
async function resetOtherAdminMfa(request, actor, targetId, code) {
  if (!isSuperAdmin(actor) || targetId === actor.id) throw new MfaError("Kun SuperAdmin kan nulstille en anden Admins 2FA.", 403);
  const limited = await authRateLimit(request, "mfa", String(actor.id));
  if (limited) return limited;
  const credential = await mfaCredential(actor.id), target = await mfaCredential(targetId);
  if (!credential) throw new MfaError("Bekr\xE6ft din egen 2FA f\xF8rst.", 403);
  if (!target) throw new MfaError("Denne administrator har ingen aktiveret 2FA at nulstille.", 409);
  const proof = await proofStatements(actor.id, credential, code);
  const validAccount = "SELECT 1 FROM players p JOIN profile_privacy a ON a.player_id=p.id WHERE p.id=? AND p.role='admin' AND a.closed_at IS NULL";
  await db().batch([
    query(`SELECT CASE WHEN EXISTS(${validAccount} AND p.pin_hash=?) AND EXISTS(${validAccount}) THEN 1 ELSE json('Admin access changed') END`, actor.id, actor.pinHash, targetId),
    ...proof,
    query("DELETE FROM admin_mfa WHERE player_id=? AND version=?", targetId, target.version),
    guardChanges(),
    query("DELETE FROM sessions WHERE player_id=?", targetId),
    query("DELETE FROM trusted_devices WHERE player_id=?", targetId),
    query("DELETE FROM mfa_challenges WHERE player_id=?", targetId),
    query("DELETE FROM pin_reset_tokens WHERE player_id=?", targetId),
    query("INSERT INTO security_mfa_events(id,occurred_at,actor_id,target_id,action,identity_confirmed) VALUES(?,?,?,?,'admin_reset',1)", crypto.randomUUID(), Math.floor(Date.now() / 1e3), actor.id, targetId)
  ]);
  return null;
}
async function finishMfa(request, code, remember) {
  const token = (await cookies()).get(CHALLENGE)?.value;
  if (!token) throw new MfaError("Loginfors\xF8get er udl\xF8bet. Log ind igen med medlemsnummer og PIN.");
  const tokenHash = await sha256(token);
  const challenge = await query("SELECT * FROM mfa_challenges WHERE token_hash=? AND expires_at>?", tokenHash, Date.now()).first();
  if (!challenge) throw new MfaError("Loginfors\xF8get er udl\xF8bet. Log ind igen.");
  const limited = await authRateLimit(request, "mfa", String(challenge.player_id));
  if (limited) return { limited };
  const attempt = await query("UPDATE mfa_challenges SET attempts=attempts+1 WHERE token_hash=? AND attempts<8 AND expires_at>? RETURNING token_hash", tokenHash, Date.now()).first();
  if (!attempt) throw new MfaError("For mange fors\xF8g. Start login igen.");
  const id = challenge.player_id, credential = await mfaCredential(id);
  const active2 = await query("SELECT p.id FROM players p JOIN profile_privacy a ON a.player_id=p.id WHERE p.id=? AND p.pin_hash=? AND p.role='admin' AND a.closed_at IS NULL", id, challenge.pin_hash).first();
  if (!active2 || (credential?.version ?? null) !== challenge.expected_version) throw new MfaError("Kontoen er \xE6ndret. Start login igen.");
  const version = challenge.secret ? random() : credential.version;
  const statements = [query("DELETE FROM mfa_challenges WHERE token_hash=? AND expires_at>? AND EXISTS(SELECT 1 FROM players p JOIN profile_privacy a ON a.player_id=p.id WHERE p.id=? AND p.pin_hash=? AND p.role='admin' AND a.closed_at IS NULL) AND (SELECT version FROM admin_mfa WHERE player_id=?) IS ?", tokenHash, Date.now(), id, challenge.pin_hash, id, challenge.expected_version), guardChanges()];
  let recoveryCodes;
  if (challenge.secret) {
    const step = await matchTotp(await unseal(challenge.secret, id), code);
    if (step === null) throw new MfaError("Koden er forkert. Kontroll\xE9r koden og telefonens klokkesl\xE6t.");
    recoveryCodes = Array.from({ length: 10 }, () => hex(crypto.getRandomValues(new Uint8Array(16))));
    const hashes = await Promise.all(recoveryCodes.map((value) => sha256(value)));
    statements.push(query("INSERT INTO admin_mfa(player_id,secret,version,last_step,recovery_hashes) VALUES(?,?,?,?,?) ON CONFLICT(player_id) DO UPDATE SET secret=excluded.secret,version=excluded.version,last_step=excluded.last_step,recovery_hashes=excluded.recovery_hashes", id, challenge.secret, version, step, JSON.stringify(hashes)), query("DELETE FROM trusted_devices WHERE player_id=?", id), query("DELETE FROM sessions WHERE player_id=?", id), query("DELETE FROM mfa_challenges WHERE player_id=?", id));
  } else statements.push(...await proofStatements(id, credential, code));
  const trustToken = remember ? random() : null, expires = Date.now() + trustMs;
  if (trustToken) statements.push(query("INSERT INTO trusted_devices(token_hash,player_id,mfa_version,expires_at) VALUES(?,?,?,?)", await sha256(trustToken), id, version, expires));
  await db().batch(statements);
  const jar = await cookies();
  jar.delete(CHALLENGE);
  if (trustToken) jar.set(TRUST, trustToken, { ...cookieOptions, expires: new Date(expires) });
  return { playerId: id, version, recoveryCodes };
}

// lib/auth.ts
var COOKIE = "aaben_bane_session";
async function createSession(playerId, mfaVersion) {
  if (await closed(playerId)) throw Error("Profilen er lukket.");
  const { cookies: cookies2 } = await import("next/headers.js");
  const db2 = getDb();
  const [player] = await db2.select({ role: players.role }).from(players).where(eq2(players.id, playerId)).limit(1);
  if (!player) throw Error("Profilen findes ikke.");
  const token = hex(crypto.getRandomValues(new Uint8Array(32))), tokenHash = await sha256(token);
  const now = /* @__PURE__ */ new Date(), expires = new Date(now.getTime() + sessionPolicy(player.role).absoluteMs);
  const result = await db2.run(sql2`INSERT INTO sessions(token_hash,player_id,created_at,last_seen_at,expires_at,mfa_version)
    SELECT ${tokenHash},${playerId},${now.toISOString()},${now.toISOString()},${expires.toISOString()},${mfaVersion ?? null}
    WHERE EXISTS(SELECT 1 FROM players p JOIN profile_privacy a ON a.player_id=p.id WHERE p.id=${playerId} AND a.closed_at IS NULL
      AND (p.role<>'admin' OR EXISTS(SELECT 1 FROM admin_mfa m WHERE m.player_id=p.id AND m.version=${mfaVersion ?? null})))`);
  if (!result.meta.changes) throw Error("Administratorlogin kr\xE6ver 2FA. Log ind igen.");
  await activity(playerId, "login");
  (await cookies2()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires
  });
}
async function destroySession() {
  await clearMfaChallenge();
  const { cookies: cookies2 } = await import("next/headers.js");
  const jar = await cookies2();
  const token = jar.get(COOKIE)?.value;
  if (token) await getDb().delete(sessions).where(eq2(sessions.tokenHash, await sha256(token)));
  jar.delete(COOKIE);
}
async function destroyAllSessions(playerId) {
  await forgetTrustedDevices(playerId);
  await getDb().delete(sessions).where(eq2(sessions.playerId, playerId));
  const { cookies: cookies2 } = await import("next/headers.js");
  (await cookies2()).delete(COOKIE);
}

// test:auth
var currentPlayer = async () => globalThis.__courtOrderTest.user;

// lib/schedule.ts
import { and as and2, asc, eq as eq3, gte, ne } from "drizzle-orm";

// lib/registration-defaults.ts
var initialRegistrationDefaults = { openDays: 2, openTime: "06:00", closeDays: 1, closeTime: "12:00" };
function parseRegistrationDefaults(input) {
  const { openDays, openTime, closeDays, closeTime } = input;
  for (const days of [openDays, closeDays]) if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 6)
    throw new Error("Antal dage f\xF8r skal v\xE6re et heltal fra 1 til 6.");
  for (const time2 of [openTime, closeTime]) if (typeof time2 !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time2))
    throw new Error("Tidspunkt skal angives som hh:mm.");
  if (closeDays > openDays || closeDays === openDays && closeTime <= openTime)
    throw new Error("Tilmeldingen skal lukke efter den \xE5bner.");
  return { openDays, openTime, closeDays, closeTime };
}

// lib/calendar.ts
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = /* @__PURE__ */ new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
var copenhagenDateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit" });
function copenhagenDate(now = /* @__PURE__ */ new Date()) {
  const parts = copenhagenDateFormatter.formatToParts(now);
  const part = (name) => parts.find((p) => p.type === name).value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function calendarEvent(date, defaults = initialRegistrationDefaults) {
  const settings = parseRegistrationDefaults(defaults);
  if (!validDate(date)) throw new Error("V\xE6lg en gyldig dato.");
  const offsetDate = (days) => {
    const result = /* @__PURE__ */ new Date(`${date}T12:00:00Z`);
    result.setUTCDate(result.getUTCDate() + days);
    return result.toISOString().slice(0, 10);
  };
  const instant = (days, time2) => {
    const localDate = offsetDate(-days);
    const candidates = [1, 2].map((offset) => new Date(Date.parse(`${localDate}T${time2}:00Z`) - offset * 36e5));
    const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const valid = candidates.filter((value) => copenhagenDate(value) === localDate && formatter.format(value) === time2);
    if (valid.length !== 1) throw new Error("Tilmeldingstidspunktet springes over eller forekommer to gange ved skift af sommer-/vintertid. V\xE6lg et andet tidspunkt.");
    return valid[0].toISOString();
  };
  return { date, registrationOpensAt: instant(settings.openDays, settings.openTime), registrationClosesAt: instant(settings.closeDays, settings.closeTime) };
}

// lib/arrangements.ts
var defaultArrangementId = 1;
var defaultArrangementSlug = "aaben-bane-aften";
var ArrangementContextError = class extends Error {
};
function arrangementSelection(query2) {
  if (query2.getAll("arrangement").length > 1 || query2.getAll("eventId").length > 1) throw new ArrangementContextError("V\xE6lg \xE9t arrangement og \xE9n spilledag.");
  const slug = query2.get("arrangement") ?? defaultArrangementSlug;
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(slug)) throw new ArrangementContextError("Ugyldigt arrangement.");
  const rawId = query2.get("eventId");
  if (rawId === null) return { slug };
  if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(Number(rawId)))
    throw new ArrangementContextError("Ugyldig spilledag.");
  return { slug, eventId: Number(rawId) };
}
function tournamentRoundTimes(firstStart, timing) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(firstStart)) throw new Error("V\xE6lg en gyldig starttid.");
  const [hours, minutes4] = firstStart.split(":").map(Number);
  const first = hours * 60 + minutes4;
  const format = tournamentTiming(timing);
  const end = first + (format.roundCount - 1) * (format.matchMinutes + format.intervalMinutes) + format.matchMinutes;
  if (end >= 24 * 60) throw new Error("Turneringen skal afsluttes samme dag.");
  const clock = (value) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  return Array.from({ length: format.roundCount }, (_, index2) => {
    const start = first + index2 * (format.matchMinutes + format.intervalMinutes);
    return { startTime: clock(start), endTime: clock(start + format.matchMinutes) };
  });
}
function simpleRegistrationInput(body) {
  for (const field of ["nHours", "requestedHours", "nPossible", "szPossible", "availability", "requestedMatches"]) {
    if (Object.hasOwn(body, field)) throw new Error("Dette arrangement bruger tilmelding uden \xF8nsker om tider eller antal kampe.");
  }
  if (body.participating !== true && body.participating !== false) throw new Error("V\xE6lg tilmelding eller afbud.");
  return { participating: body.participating };
}
function canWithdrawSimpleRegistration(event, signup) {
  return event.status === "draft" && !event.planningInProgress && !!signup && (signup.status === "active" || signup.status === "waitlist");
}

// lib/schedule.ts
async function ensureEvent(now = /* @__PURE__ */ new Date(), arrangementId = defaultArrangementId) {
  const db2 = getDb();
  const [testEvent] = await db2.select().from(events).where(and2(eq3(events.arrangementId, arrangementId), eq3(events.testActive, true), eq3(events.isTest, true), eq3(events.archived, false))).orderBy(asc(events.date)).limit(1);
  if (testEvent) return testEvent;
  const [next] = await db2.select().from(events).where(and2(eq3(events.arrangementId, arrangementId), gte(events.date, copenhagenDate(now)), eq3(events.archived, false), ne(events.status, "cancelled"))).orderBy(asc(events.date)).limit(1);
  if (next) {
    if (arrangementId === defaultArrangementId && !next.isTest && next.status === "draft" && next.registrationOverride === "auto" && !next.registrationScheduleCustom && now.getTime() < Date.parse(next.registrationOpensAt)) {
      const [stored] = await db2.select().from(registrationDefaults).where(eq3(registrationDefaults.id, 1)).limit(1);
      const schedule = calendarEvent(next.date, stored ? parseRegistrationDefaults(stored) : initialRegistrationDefaults);
      if (schedule.registrationOpensAt !== next.registrationOpensAt || schedule.registrationClosesAt !== next.registrationClosesAt) {
        const [updated] = await db2.update(events).set(schedule).where(and2(eq3(events.id, next.id), eq3(events.registrationOpensAt, next.registrationOpensAt), eq3(events.registrationClosesAt, next.registrationClosesAt), eq3(events.registrationScheduleCustom, false), eq3(events.registrationOverride, "auto"), eq3(events.status, "draft"))).returning();
        if (updated) return updated;
        return (await db2.select().from(events).where(eq3(events.id, next.id)).limit(1))[0] ?? null;
      }
    }
    return next;
  }
  return null;
}

// lib/arrangement-context.ts
import { and as and3, eq as eq4 } from "drizzle-orm";
async function resolveArrangementContext(query2, now = /* @__PURE__ */ new Date()) {
  const selection = arrangementSelection(query2);
  const db2 = getDb();
  const [arrangement] = await db2.select().from(arrangements).where(eq4(arrangements.slug, selection.slug)).limit(1);
  if (!arrangement) throw new ArrangementContextError("Arrangementet findes ikke.");
  if (selection.eventId !== void 0) {
    const [event] = await db2.select().from(events).where(and3(
      eq4(events.id, selection.eventId),
      eq4(events.arrangementId, arrangement.id),
      eq4(events.archived, false)
    )).limit(1);
    if (!event) throw new ArrangementContextError("Spilledagen findes ikke i det valgte arrangement.");
    return { arrangement, event };
  }
  if (arrangement.format === "new_year") {
    const [event] = await db2.select().from(events).where(and3(
      eq4(events.arrangementId, arrangement.id),
      eq4(events.archived, false)
    )).limit(1);
    return { arrangement, event: event ?? null };
  }
  return { arrangement, event: await ensureEvent(now, arrangement.id) };
}

// lib/tournament-server.ts
import { and as and5, asc as asc3, eq as eq6, sql as sql4 } from "drizzle-orm";

// lib/optimizer-server.ts
import { and as and4, asc as asc2, desc, eq as eq5, gte as gte2, lt, ne as ne2, sql as sql3 } from "drizzle-orm";

// lib/tournament-format.ts
var minutes2 = (value) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
var tournamentClock = (value) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
function tournamentConfig(value, options = {}) {
  if (!value || typeof value !== "object") throw new Error("Angiv turneringens tider og baner.");
  const input = value;
  const legacy = input.startTime === void 0 && typeof input.firstStart === "string";
  const timing = tournamentTiming(legacy ? void 0 : input);
  const clock = (time2) => typeof time2 === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time2);
  if (!clock(input.endTime) || !(legacy ? clock(input.firstStart) : clock(input.startTime))) throw new Error("Angiv gyldige tidspunkter.");
  const start = legacy ? minutes2(input.firstStart) - timing.intervalMinutes : minutes2(input.startTime);
  if (start < 0 || start >= minutes2(input.endTime)) throw new Error("Start skal ligge f\xF8r slut p\xE5 samme dag.");
  const firstStart = tournamentClock(start + timing.intervalMinutes);
  const rounds = tournamentRoundTimes(firstStart, timing);
  if (!options.allowShortWindow && rounds.at(-1).endTime > input.endTime)
    throw new Error("Der skal v\xE6re plads til alle runder, opvarmning og baneskift inden sluttidspunktet.");
  if (!Array.isArray(input.courts) || !input.courts.length || input.courts.length * timing.roundCount > 32 || input.courts.some((court) => !Number.isSafeInteger(court) || court < 1 || court > 99) || new Set(input.courts).size !== input.courts.length) throw new Error("V\xE6lg forskellige baner fra 1 til 99. Antal baner \xD7 antal runder m\xE5 h\xF8jst v\xE6re 32.");
  return { ...timing, startTime: tournamentClock(start), firstStart, endTime: input.endTime, courts: [...input.courts] };
}

// lib/registration.ts
function registrationDateParts(value) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const get = (name) => parts.find((part) => part.type === name).value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: get("hour") };
}
function registrationInstant(date, hour) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`)) || (/* @__PURE__ */ new Date(`${date}T12:00:00Z`)).toISOString().slice(0, 10) !== date || typeof hour !== "string" || !/^(0[0-9]|1[0-9]|2[0-3])$/.test(hour)) throw new Error("V\xE6lg en gyldig dato og en hel time.");
  const candidates = [1, 2].map((offset) => new Date(Date.parse(`${date}T${hour}:00:00Z`) - offset * 36e5).toISOString()).filter((value) => {
    const local = registrationDateParts(value);
    return local.date === date && local.hour === hour;
  });
  if (candidates.length !== 1) throw new Error("Denne time springes over eller forekommer to gange ved skift mellem sommer- og vintertid. V\xE6lg en anden time.");
  return candidates[0];
}
function registrationSchedule(input) {
  const instant = (kind) => {
    const time2 = input[`${kind}Time`];
    if (time2 === void 0) return registrationInstant(input[`${kind}Date`], input[`${kind}Hour`]);
    if (typeof time2 !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time2)) throw new Error("Angiv tidspunkt som hh:mm.");
    return new Date(Date.parse(registrationInstant(input[`${kind}Date`], time2.slice(0, 2))) + Number(time2.slice(3)) * 6e4).toISOString();
  };
  const registrationOpensAt = instant("opens");
  const registrationClosesAt = instant("closes");
  if (registrationOpensAt >= registrationClosesAt) throw new Error("Sluttidspunktet skal v\xE6re efter starttidspunktet.");
  return { registrationOpensAt, registrationClosesAt };
}
function registrationIsOpen(event, now = Date.now()) {
  if (event.status === "cancelled" || event.planningInProgress) return false;
  if (event.registrationOverride === "open") return true;
  if (event.registrationOverride === "closed") return false;
  return now >= Date.parse(event.registrationOpensAt) && now <= Date.parse(event.registrationClosesAt);
}
var planningMessage = "Planl\xE6gning af kampe er i gang. Afvent venligst, til den endelige kampplan er klar.";
function canEditSignup(event, signup, now = Date.now()) {
  if (event.planningInProgress || event.status === "cancelled") return false;
  if (registrationIsOpen(event, now)) return true;
  return event.status === "draft" && (event.registrationOverride === "closed" || now > Date.parse(event.registrationClosesAt)) && !!signup && ["active", "waitlist"].includes(signup.status) && signup.requestedHours !== null && signup.requestedHours > 0;
}
function firstMatchInstant(date, starts) {
  const first = starts.map((time2) => time2.replace(".", ":")).filter((time2) => /^\d{2}:\d{2}$/.test(time2)).sort()[0];
  if (!first) throw new Error("F\xF8rste kamptid mangler.");
  const [hour, minute] = first.split(":");
  if (Number(minute) > 59) throw new Error("Ugyldig kamptid.");
  return new Date(Date.parse(registrationInstant(date, hour)) + Number(minute) * 6e4).toISOString();
}
function waitlistIsOpen(event, firstMatchAt, now = Date.now()) {
  return !event.planningInProgress && event.status !== "cancelled" && !registrationIsOpen(event, now) && now > Date.parse(event.registrationClosesAt) && now < Date.parse(firstMatchAt);
}

// lib/birth-year.ts
function currentYear(now = /* @__PURE__ */ new Date()) {
  return Number(copenhagenDate(now).slice(0, 4));
}
function birthYearOptions(now = /* @__PURE__ */ new Date()) {
  const latest = currentYear(now) - 16;
  return Array.from({ length: Math.max(0, latest - 1940 + 1) }, (_, index2) => latest - index2);
}
function ageFromBirthYear(birthYear, now = /* @__PURE__ */ new Date()) {
  return birthYear == null ? null : currentYear(now) - birthYear;
}

// lib/kampplan-rows.js
var keys = ["A", "B", "C", "D", "E", "F", "G"];
var time = (value) => /^(?:[01]?\d|2[0-3])[:.][0-5]\d$/.test(value);
function normalizeKampplanRows(rows) {
  if (!Array.isArray(rows)) return [];
  const matches2 = [];
  for (const source of rows) {
    const row = Object.fromEntries(keys.map((key) => [key, String(source?.[key] ?? "").trim()]));
    const court = Number(row.C.replace(/^Bane\s*/i, ""));
    const valid = time(row.A) && time(row.B) && /^(?:Bane\s*)?[1-9]\d*$/i.test(row.C) && Number.isSafeInteger(court) && (["D", "E", "F", "G"].every((key) => row[key]) || ["D", "E"].filter((key) => row[key]).length === 1 && ["F", "G"].filter((key) => row[key]).length === 1);
    if (!valid) {
      if (matches2.length) break;
      continue;
    }
    matches2.push(row);
  }
  return matches2;
}

// lib/optimizer-server.ts
function optimizerRevisionSql(eventId) {
  return sql3`json_array(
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
async function loadOptimizerInput(eventId, weights, forScoring = false, manualEdit = false, registrationsOnly = false) {
  const db2 = getDb();
  const [target] = await db2.select({ format: arrangements.format, event: events }).from(events).innerJoin(arrangements, eq5(events.arrangementId, arrangements.id)).where(eq5(events.id, eventId)).limit(1);
  const tournament = target?.format === "new_year";
  const event = tournament ? target.event : await ensureEvent();
  const revisionRows = await db2.all(sql3`SELECT ${optimizerRevisionSql(eventId)} AS revision`);
  const revision = revisionRows[0].revision;
  const config = tournament ? tournamentConfig(JSON.parse(event.formatConfig || "null")) : null;
  const schedule = config ? { courtOrder: { whole: config.courts, half: config.courts }, slots: tournamentRoundTimes(config.firstStart, config).flatMap((round) => config.courts.map((court) => ({ court, startTime: round.startTime }))) } : await loadPlaySchedule();
  const { courtOrder, slots } = schedule;
  if (!event || event.id !== eventId) throw new Error("Spillerunden er \xE6ndret. Genindl\xE6s siden.");
  if (event.archived || event.status === "cancelled") throw new Error("Spilledagen er ikke aktiv.");
  if (!forScoring && event.status !== "draft") throw new Error("Der kan kun foresl\xE5s kampe for en kladde.");
  if (!forScoring && (registrationIsOpen(event) || event.registrationOverride === "auto" && /* @__PURE__ */ new Date() < new Date(event.registrationClosesAt)))
    throw new Error("Luk tilmeldingen, f\xF8r der foresl\xE5s kampe.");
  const now = /* @__PURE__ */ new Date();
  const members = await db2.select({ id: players.id, memberNo: players.memberNo, name: players.name, cr: players.christinRanking, spouseNo: players.spouseNo, spouseMode: players.spouseMode, birthYear: players.birthYear, gender: players.gender, suspendedEventId: players.suspendedEventId }).from(players).orderBy(asc2(players.id));
  const registrations = await db2.select().from(signups).where(and4(eq5(signups.eventId, event.id), ne2(signups.status, "cancelled"))).orderBy(asc2(signups.signupOrder), asc2(signups.id));
  const existing = await db2.select().from(matches).where(eq5(matches.eventId, event.id));
  const closed2 = new Set((await db2.all(sql3`SELECT player_id FROM profile_privacy WHERE closed_at IS NOT NULL`)).map((p) => p.player_id));
  const people = new Map(members.map((p) => [p.id, p]));
  const nativeMatch = (m) => {
    const ids = JSON.parse(m.playerIds);
    if (![2, 4].includes(ids.length)) throw new Error("En tidligere eller l\xE5st kamp har et ugyldigt antal spillere.");
    return { court: m.court, startTime: m.startTime, team1: ids.slice(0, ids.length / 2), team2: ids.slice(ids.length / 2) };
  };
  const previous = tournament ? [] : await db2.select().from(events).where(and4(
    eq5(events.arrangementId, event.arrangementId),
    gte2(events.date, HISTORY_START),
    lt(events.date, event.date),
    lt(events.date, copenhagenDate()),
    eq5(events.status, "published"),
    eq5(events.isTest, false)
  )).orderBy(desc(events.date));
  const history = [];
  const normalize2 = (s) => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("da-DK");
  const resolve = (name) => {
    const found = members.filter((p) => normalize2(p.name) === normalize2(name));
    if (found.length !== 1) throw new Error(`Navnet \u201C${name}\u201D i kamphistorikken kan ikke knyttes entydigt til et medlem. Ret historikken, f\xF8r algoritmen bruges.`);
    return found[0].id;
  };
  for (const round of previous) {
    const stored = await db2.select().from(matches).where(eq5(matches.eventId, round.id)).orderBy(asc2(matches.startTime), asc2(matches.court));
    const imported = round.importedKampplan ? normalizeKampplanRows(JSON.parse(round.importedKampplan)) : [];
    const isAlgorithmPlan = round.importedKampplan && JSON.parse(round.importedKampplan)[0]?._optimizerRevision;
    const games = isAlgorithmPlan || !imported.length ? stored.map(nativeMatch) : imported.map((row) => ({
      team1: [row.D, row.E].filter(Boolean).map(resolve),
      team2: [row.F, row.G].filter(Boolean).map(resolve)
    }));
    if (!games.length) continue;
    history.push({ date: round.date, matches: games });
    if (history.length === 3) break;
  }
  const input = {
    ...tournament ? { format: "new_year", tournamentTiming: { roundCount: config.roundCount, matchMinutes: config.matchMinutes, intervalMinutes: config.intervalMinutes } } : {},
    optimizerPriorities: await loadOptimizerPriorities(),
    forbiddenMemberPairs: await loadForbiddenPairs(),
    optimizerResources: await loadOptimizerResources(),
    players: registrations.filter((s) => (tournament ? s.status === "active" : (s.requestedHours ?? 0) > 0) && !closed2.has(s.playerId) && people.get(s.playerId)?.suspendedEventId !== event.id).map((s) => {
      const p = people.get(s.playerId);
      if (!p) throw new Error("En tilmeldt spiller findes ikke l\xE6ngere.");
      return { id: p.id, memberNo: p.memberNo, spouseNo: p.spouseNo, spouseMode: p.spouseMode, cr: p.cr, age: ageFromBirthYear(p.birthYear, now), gender: p.gender, availability: tournament ? tournamentRoundTimes(config.firstStart, config).map((r) => r.startTime) : JSON.parse(s.availability), requestedHours: tournament ? Math.min(3, config.roundCount) : s.requestedHours, signupOrder: s.signupOrder, status: s.status };
    }),
    slots,
    locked: existing.filter((m) => m.locked).map(nativeMatch),
    history,
    weights: parseAlgorithmWeights({ ...await loadOptimizerDefaults(), ...weights ?? {} })
  };
  if (tournament && !registrationsOnly && (manualEdit || forScoring) && event.importedKampplan) {
    const count2 = JSON.parse(event.importedKampplan)[0]?._optimizerAllocatedMatches;
    if (count2 !== 2 && count2 !== 3) throw new Error("Turneringens gemte kampfordeling mangler.");
    input.equalMatchCount = count2;
  }
  if (!tournament && !registrationsOnly && (manualEdit || forScoring)) {
    const registered = new Set(input.players.map((p) => p.id));
    for (const p of members) if (!registered.has(p.id) && !closed2.has(p.id) && p.suspendedEventId !== event.id) {
      input.players.push({
        id: p.id,
        memberNo: p.memberNo,
        cr: p.cr,
        gender: p.gender,
        age: ageFromBirthYear(p.birthYear, now),
        spouseNo: p.spouseNo,
        spouseMode: p.spouseMode,
        availability: [...new Set(slots.map((s) => s.startTime))],
        requestedHours: 3,
        signupOrder: p.id,
        status: "active",
        manualCandidate: true
      });
    }
  } else validateOptimizerInput(input);
  if (registrationsOnly || !forScoring && !manualEdit) validateProposal(input.locked, input, { partial: true });
  const after = await db2.all(sql3`SELECT ${optimizerRevisionSql(eventId)} AS revision`);
  if (after[0].revision !== revision) throw new Error("Data blev \xE6ndret under indl\xE6sningen. Pr\xF8v igen.");
  const fingerprintBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ revision, weights: input.weights, year: currentYear(now) })));
  const fingerprint = Array.from(new Uint8Array(fingerprintBytes), (b) => b.toString(16).padStart(2, "0")).join("");
  return {
    input,
    fingerprint,
    revision,
    names: new Map(members.map((p) => [p.id, p.name])),
    event,
    courtOrder,
    storedPlan: existing.map(nativeMatch)
  };
}

// lib/contact-visibility.ts
function visiblePlanContact(person) {
  return {
    id: person.id,
    name: person.name,
    email: person.emailVisible ? person.email : "",
    phone: person.phoneVisible ? person.phone : "",
    phoneCountryCode: person.phoneVisible ? person.phoneCountryCode : ""
  };
}

// lib/tournament-server.ts
async function tournamentState(context, user, profileUser) {
  const { arrangement, event } = context;
  const db2 = getDb();
  const catalog = await db2.select().from(arrangements).orderBy(asc3(arrangements.id));
  const config = event?.formatConfig ? tournamentConfig(JSON.parse(event.formatConfig), { allowShortWindow: true }) : null;
  const scheduleNeedsUpdate = !!config && config.endTime < tournamentRoundTimes(config.firstStart, config).at(-1).endTime;
  const base = {
    arrangement,
    arrangements: catalog,
    event: event ? { ...event, importedKampplan: "" } : null,
    tournamentConfig: config,
    rounds: config ? tournamentRoundTimes(config.firstStart, config) : [],
    scheduleNeedsUpdate,
    isOpen: !!event && !!config && !scheduleNeedsUpdate && event.status === "draft" && registrationIsOpen(event),
    authenticated: !!user,
    user: profileUser
  };
  if (!user) return base;
  const registeredMembers = event ? await db2.select({ id: players.id, name: players.name }).from(signups).innerJoin(players, eq6(players.id, signups.playerId)).where(and5(eq6(signups.eventId, event.id), eq6(signups.status, "active"))).orderBy(asc3(players.name)) : [];
  const activeJob = event ? await db2.get(sql4`SELECT id FROM optimizer_jobs WHERE event_id=${event.id} AND status IN ('queued','running') LIMIT 1`) : void 0;
  const [signup] = event ? await db2.select().from(signups).where(and5(eq6(signups.eventId, event.id), eq6(signups.playerId, user.id))).limit(1) : [];
  const roster = user.role === "admin" && event ? await db2.select({ id: signups.id, playerId: signups.playerId, status: signups.status, signupOrder: signups.signupOrder, name: players.name }).from(signups).innerJoin(players, eq6(players.id, signups.playerId)).where(eq6(signups.eventId, event.id)).orderBy(asc3(signups.signupOrder), asc3(signups.id)) : [];
  const members = user.role === "admin" ? await db2.select().from(players).where(sql4`EXISTS(SELECT 1 FROM profile_privacy WHERE player_id=${players.id} AND closed_at IS NULL)`).orderBy(asc3(players.name)) : [];
  const safeMembers = members.map((member) => {
    const { pinHash, age, ...safe } = member;
    void pinHash;
    void age;
    return { ...safe, isSuperAdmin: isSuperAdmin(member) };
  });
  const raw = event?.importedKampplan ? JSON.parse(event.importedKampplan) : [];
  const showPlan = !!event && (user.role === "admin" || event.status === "published");
  const rows = showPlan ? normalizeKampplanRows(raw) : [];
  const native = showPlan ? await db2.select().from(matches).where(eq6(matches.eventId, event.id)) : [];
  const activeIds = showPlan ? await db2.select({ id: signups.playerId }).from(signups).where(and5(eq6(signups.eventId, event.id), eq6(signups.status, "active"))) : [];
  const plannedIds = [...new Set(native.flatMap((match) => JSON.parse(match.playerIds)))].sort((a, b) => a - b);
  const currentSlots = config ? tournamentRoundTimes(config.firstStart, config).flatMap((round) => config.courts.map((court) => `${court}/${round.startTime}`)).sort() : [];
  const planOutdated = !!rows.length && (scheduleNeedsUpdate || raw[0]?._optimizerFormatProtocol !== 3 || JSON.stringify(raw[0]?._optimizerTiming) !== JSON.stringify(config ? tournamentTiming(config) : null) || JSON.stringify(plannedIds) !== JSON.stringify(activeIds.map((row) => row.id).sort((a, b) => a - b)) || JSON.stringify(raw[0]?._optimizerSlots) !== JSON.stringify(currentSlots));
  const exposePlan = user.role === "admin" || !planOutdated;
  const ownKeys = new Set(native.filter((match) => JSON.parse(match.playerIds).includes(user.id)).map((match) => `${match.court}/${match.startTime}`));
  const contacts = showPlan ? await db2.select({ id: players.id, name: players.name, email: players.email, phone: players.phone, phoneCountryCode: players.phoneCountryCode, emailVisible: players.emailVisible, phoneVisible: players.phoneVisible }).from(players) : [];
  const planContacts = rows.flatMap((row) => {
    const match = native.find((match2) => String(match2.court) === String(row.C) && match2.startTime === row.A);
    return match ? JSON.parse(match.playerIds).flatMap((id, index2) => {
      const person = contacts.find((member) => member.id === id);
      return person ? [{ ...visiblePlanContact(person), name: row[["D", "E", "F", "G"][index2]] }] : [];
    }) : [];
  });
  const superAdmin = isSuperAdmin(user);
  const [registrationSettings] = user.role === "admin" ? await db2.select().from(registrationDefaults).where(eq6(registrationDefaults.id, 1)).limit(1) : [];
  return {
    ...base,
    registeredMembers,
    signup: signup ? { id: signup.id, status: signup.status, signupOrder: signup.signupOrder } : null,
    importedMatches: exposePlan ? rows : [],
    ownMatches: exposePlan ? rows.filter((row) => ownKeys.has(`${row.C}/${row.A}`)) : [],
    planContacts: exposePlan ? planContacts : [],
    planOutdated,
    optimizerRunning: !!activeJob,
    planRevision: showPlan ? raw[0]?._optimizerRevision ?? null : null,
    allocatedMatches: showPlan ? raw[0]?._optimizerAllocatedMatches ?? null : null,
    adminPlanScores: superAdmin ? raw.map((row) => row._optimizerScore ?? null) : void 0,
    canWithdraw: !!event && canWithdrawSimpleRegistration(event, signup ?? null),
    roster: roster.map((row) => ({ ...row, assigned: native.filter((match) => JSON.parse(match.playerIds).includes(row.playerId)).length })),
    players: safeMembers,
    optimizerDescriptions: superAdmin ? optimizerHelp : void 0,
    optimizerDefaults: superAdmin ? await loadOptimizerDefaults() : void 0,
    optimizerWeights: superAdmin && event ? await loadEventOptimizerWeights(event.id) : void 0,
    optimizerPriorities: superAdmin ? await loadOptimizerPriorities() : void 0,
    optimizerResources: superAdmin ? await loadOptimizerResources() : void 0,
    forbiddenMemberPairs: superAdmin ? await loadForbiddenPairs() : void 0,
    registrationDefaults: user.role === "admin" ? registrationSettings ? parseRegistrationDefaults(registrationSettings) : initialRegistrationDefaults : void 0,
    ...user.role === "admin" ? await loadPlaySchedule() : {}
  };
}
function failure(message, status = 400) {
  return Response.json({ error: message }, { status });
}
async function tournamentAction(context, user, body) {
  const { event, arrangement } = context;
  const db2 = getDb();
  const admin = user.role === "admin";
  const noActiveJob = event ? sql4`NOT EXISTS(SELECT 1 FROM optimizer_jobs WHERE event_id=${event.id} AND status IN ('queued','running'))` : sql4`1=1`;
  if (body.action === "configure_tournament") {
    if (!admin) return failure("Kun administratorer kan konfigurere turneringen.", 403);
    if (body.eventId !== (event?.id ?? null)) return failure("Spilledagen er \xE6ndret. Genindl\xE6s siden.", 409);
    const config = tournamentConfig(body.config);
    if (!validDate(body.date))
      return failure("V\xE6lg en gyldig dato.");
    const schedule = registrationSchedule(body);
    if (schedule.registrationClosesAt >= firstMatchInstant(body.date, [config.startTime])) return failure("Tilmeldingen skal lukke f\xF8r opvarmningen starter.");
    const values = { date: body.date, ...schedule, formatConfig: JSON.stringify(config), registrationScheduleCustom: true };
    if (!event) {
      await db2.insert(events).values({ ...values, arrangementId: arrangement.id, registrationOverride: "closed" });
    } else {
      if (event.status === "cancelled") return failure("Turneringen er aflyst.", 409);
      if (event.planningInProgress || event.status === "published") {
        if (body.date !== event.date || schedule.registrationOpensAt !== event.registrationOpensAt || schedule.registrationClosesAt !== event.registrationClosesAt)
          return failure("Efter beregningsstart kan kun spilletider og baner \xE6ndres.", 409);
      }
      const expected = body.expectedSetup;
      if (!expected || expected.date !== event.date || expected.formatConfig !== event.formatConfig || expected.registrationOpensAt !== event.registrationOpensAt || expected.registrationClosesAt !== event.registrationClosesAt)
        return failure("Ops\xE6tningen er \xE6ndret. Genindl\xE6s siden.", 409);
      const changed = await db2.update(events).set(values).where(and5(eq6(events.id, event.id), eq6(events.date, event.date), eq6(events.formatConfig, event.formatConfig), eq6(events.status, event.status), eq6(events.planningInProgress, event.planningInProgress), noActiveJob, eq6(events.archived, false), eq6(events.registrationOpensAt, event.registrationOpensAt), eq6(events.registrationClosesAt, event.registrationClosesAt))).returning({ id: events.id });
      if (!changed.length) return failure("Ops\xE6tningen er \xE6ndret. Genindl\xE6s siden.", 409);
    }
    return null;
  }
  if (!event || body.eventId !== event.id) return failure("V\xE6lg turneringens aktuelle spilledag.", 409);
  if (body.action === "publish_tournament") {
    if (!admin) return failure("Kun administratorer kan offentligg\xF8re kampplanen.", 403);
    const metadata = event.importedKampplan ? JSON.parse(event.importedKampplan)[0] : null;
    if (!metadata || body.planRevision !== metadata._optimizerRevision) return failure("Kampplanen er \xE6ndret. Genindl\xE6s siden.", 409);
    const loaded = await loadOptimizerInput(event.id, metadata._optimizerWeights, true, false, true);
    if (metadata._optimizerFormatProtocol !== 3 || JSON.stringify(metadata._optimizerTiming) !== JSON.stringify(loaded.input.tournamentTiming))
      return failure("Tidsops\xE6tningen er \xE6ndret. Beregn en ny kampplan f\xF8r offentligg\xF8relse.", 409);
    const target = metadata._optimizerAllocatedMatches;
    if (target !== 2 && target !== 3) return failure("Kampfordelingen mangler.", 409);
    validateProposal(loaded.storedPlan, { ...loaded.input, equalMatchCount: target }, { manualEdit: true });
    const changed = await db2.update(events).set({ status: "published", publishedAt: (/* @__PURE__ */ new Date()).toISOString(), planningInProgress: false }).where(and5(
      eq6(events.id, event.id),
      eq6(events.status, "draft"),
      eq6(events.importedKampplan, event.importedKampplan),
      sql4`${optimizerRevisionSql(event.id)}=${loaded.revision}`,
      sql4`NOT EXISTS(SELECT 1 FROM optimizer_jobs WHERE event_id=${event.id} AND status IN ('queued','running'))`
    )).returning({ id: events.id });
    if (!changed.length) return failure("Data eller beregning er \xE6ndret. Genindl\xE6s siden.", 409);
    return null;
  }
  if (body.action === "set_tournament_registration") {
    if (!admin) return failure("Kun administratorer kan \xE6ndre tilmeldingsstatus.", 403);
    if (!["auto", "open", "closed"].includes(String(body.mode))) return failure("V\xE6lg en gyldig tilmeldingsstatus.");
    if (!event.formatConfig) return failure("Ops\xE6t tider og baner f\xF8rst.", 409);
    if (body.mode !== "closed") tournamentConfig(JSON.parse(event.formatConfig));
    const changed = await db2.update(events).set({ registrationOverride: body.mode }).where(and5(eq6(events.id, event.id), eq6(events.status, "draft"), eq6(events.planningInProgress, false))).returning({ id: events.id });
    if (!changed.length) return failure(planningMessage, 409);
    return null;
  }
  if (body.action !== "simple_signup" && body.action !== "admin_simple_signup") return failure("Denne handling er ikke tilg\xE6ngelig for turneringen endnu.", 409);
  const administrative = body.action === "admin_simple_signup";
  if (administrative && !admin) return failure("Kun administratorer kan tilmelde andre medlemmer.", 403);
  if (!administrative && Object.hasOwn(body, "playerId")) return failure("Du kan kun \xE6ndre din egen tilmelding.", 403);
  const playerId = administrative ? body.playerId : user.id;
  if (typeof playerId !== "number" || !Number.isSafeInteger(playerId) || playerId < 1) return failure("V\xE6lg et medlem.");
  const { participating } = simpleRegistrationInput(body);
  const [member] = await db2.select({ id: players.id, suspendedEventId: players.suspendedEventId }).from(players).where(and5(eq6(players.id, playerId), sql4`EXISTS(SELECT 1 FROM profile_privacy WHERE player_id=${players.id} AND closed_at IS NULL)`)).limit(1);
  if (!member) return failure("Medlemmet findes ikke.", 404);
  if (participating && member.suspendedEventId === event.id) return failure("Medlemmet kan ikke tilmeldes denne spilledag.", 409);
  const [previous] = await db2.select().from(signups).where(and5(eq6(signups.eventId, event.id), eq6(signups.playerId, playerId))).limit(1);
  if (event.status === "cancelled" || !administrative && (event.status !== "draft" || event.planningInProgress)) return failure(planningMessage, 409);
  if (!event.formatConfig) return failure("Turneringens ops\xE6tning mangler.", 409);
  if (participating) tournamentConfig(JSON.parse(event.formatConfig));
  if (!administrative) {
    if (participating && !registrationIsOpen(event)) return failure("Tilmeldingen er lukket.");
    if (!participating && !canWithdrawSimpleRegistration(event, previous ?? null)) return failure("Din tilmelding kan ikke afmeldes.", 409);
  }
  if (previous && body.expectedStatus !== previous.status) return failure("Tilmeldingen er \xE6ndret. Genindl\xE6s siden.", 409);
  if ((body.expectedSignupOrder ?? null) !== (previous?.signupOrder ?? null)) return failure("Tilmeldingsr\xE6kkef\xF8lgen er \xE6ndret. Genindl\xE6s siden.", 409);
  if (!previous && body.expectedStatus !== null) return failure("Tilmeldingen er \xE6ndret. Genindl\xE6s siden.", 409);
  const guard = sql4`EXISTS(SELECT 1 FROM events WHERE id=${event.id} AND arrangement_id=${arrangement.id}
    AND status=${event.status} AND (${administrative ? 1 : 0}=1 OR (status='draft' AND planning_in_progress=0)) AND archived=0 AND format_config=${event.formatConfig}
    AND registration_override=${event.registrationOverride} AND registration_opens_at=${event.registrationOpensAt}
    AND registration_closes_at=${event.registrationClosesAt}
    AND (${administrative || !participating ? 1 : 0}=1 OR registration_override='open' OR
      (registration_override='auto' AND julianday('now') BETWEEN julianday(registration_opens_at) AND julianday(registration_closes_at))))
    AND ${noActiveJob}
    AND EXISTS(SELECT 1 FROM profile_privacy WHERE player_id=${playerId} AND closed_at IS NULL)
    AND EXISTS(SELECT 1 FROM players WHERE id=${playerId} AND (${participating ? 1 : 0}=0 OR suspended_event_id IS NULL OR suspended_event_id<>${event.id}))`;
  const status = participating ? "active" : "cancelled";
  if (previous) {
    const changed = await db2.update(signups).set({ status, requestedHours: null, availability: "[]", ...participating ? {} : { signupOrder: null } }).where(and5(eq6(signups.id, previous.id), eq6(signups.status, previous.status), sql4`${signups.signupOrder} IS ${previous.signupOrder}`, guard)).returning({ id: signups.id });
    if (!changed.length) return failure("Tilmeldingen eller turneringen er \xE6ndret. Genindl\xE6s siden.", 409);
  } else {
    if (!participating) return failure("Du er ikke tilmeldt.", 409);
    const inserted = await db2.all(sql4`INSERT INTO signups(event_id,player_id,requested_hours,availability,status)
      SELECT ${event.id},${playerId},NULL,'[]','active' WHERE ${guard}
      ON CONFLICT(event_id,player_id) DO NOTHING RETURNING id`);
    if (!inserted.length) return failure("Tilmeldingen eller turneringen er \xE6ndret. Genindl\xE6s siden.", 409);
  }
  return null;
}

// lib/resend-delivery.ts
var EmailDeliveryError = class extends Error {
  constructor(uncertain) {
    super("E-mailen kunne ikke sendes. Pr\xF8v igen senere eller kontakt aabenbaneaften@hik.dk");
    this.uncertain = uncertain;
  }
};
async function deliverEmail(apiKey, body, options = {}) {
  const request = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const reference = crypto.randomUUID();
  let uncertain = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    let status = 0;
    let code = "network_error";
    let retry = true;
    let delay = 500 * 2 ** attempt;
    try {
      const response = await request("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(4e3),
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": reference },
        body
      });
      status = response.status;
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        console.info("email_accepted", { reference, providerId: result.id, attempt: attempt + 1 });
        return;
      }
      code = typeof result.name === "string" && /^[a-z_]+$/.test(result.name) ? result.name : "provider_error";
      uncertain ||= status >= 500;
      retry = status >= 500 || status === 429 && !["daily_quota_exceeded", "monthly_quota_exceeded"].includes(code) || code === "concurrent_idempotent_requests";
      const after = response.headers.get("retry-after");
      if (after !== null) {
        const seconds = Number(after);
        const milliseconds = Number.isFinite(seconds) ? seconds * 1e3 : Date.parse(after) - Date.now();
        if (Number.isFinite(milliseconds)) delay = Math.max(delay, milliseconds);
      }
    } catch {
      uncertain = true;
    }
    console.warn("email_attempt_failed", { reference, status, code, attempt: attempt + 1, uncertain });
    if (!retry || delay > 1500 || attempt === 2) throw new EmailDeliveryError(uncertain);
    await sleep(delay);
  }
}

// lib/email.ts
async function sendEmail(message) {
  const apiKey = getCloudflareContext().env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("email_configuration_missing", { binding: "RESEND_API_KEY" });
    throw new Error("E-mail er ikke konfigureret i dette milj\xF8 (RESEND_API_KEY mangler).");
  }
  await deliverEmail(apiKey, JSON.stringify({
    from: "\xC5ben Bane Aften <mail@aabenbaneaften.dk>",
    reply_to: "aabenbaneaften@hik.dk",
    to: [message.to],
    subject: message.subject,
    html: message.html,
    text: message.text
  }));
  await recordSecurityEvent("mail_sent");
}

// lib/welcome-email.ts
function welcomeEmail(to) {
  return {
    to,
    subject: "Velkommen til \xC5ben Bane Aften",
    text: "Hej HIK-medlem\n\nTak fordi du har oprettet dig p\xE5 https://aabenbaneaften.dk.\n\nDin profil er nu klar, og du kan logge ind og tilmelde dig \xC5ben Bane Aften, n\xE5r tilmeldingen er \xE5ben.\n\nVi gl\xE6der os til at se dig p\xE5 banen \u{1F3BE}\n\nVenlig hilsen\nChristin\n\xC5ben Bane Aften",
    html: '<p>Hej HIK-medlem</p><p>Tak fordi du har oprettet dig p\xE5 <strong><a href="https://aabenbaneaften.dk">aabenbaneaften.dk</a></strong>.</p><p>Din profil er nu klar, og du kan logge ind og tilmelde dig \xC5ben Bane Aften, n\xE5r tilmeldingen er \xE5ben.</p><p>Vi gl\xE6der os til at se dig p\xE5 banen \u{1F3BE}</p><p>Venlig hilsen<br>Christin<br>\xC5ben Bane Aften</p>'
  };
}
async function sendWelcomeEmail(to, send) {
  try {
    await send(welcomeEmail(to));
    return null;
  } catch {
    return "Din profil er oprettet, men velkomstmailen kunne ikke sendes. Du kan bruge din profil og logge ind som normalt.";
  }
}

// lib/spouse-settings.ts
function spouseSettings(body, current, memberNo, members) {
  const spouseNo = body.spouseNo === void 0 ? current.spouseNo : body.spouseNo;
  const spouseMode = body.spouseMode === void 0 ? current.spouseMode : body.spouseMode;
  if (spouseNo === null && spouseMode === null) return { spouseNo, spouseMode };
  if (typeof spouseNo !== "number" || !Number.isSafeInteger(spouseNo) || spouseNo <= 0 || ![1, 2].includes(spouseMode))
    throw new Error("V\xE6lg b\xE5de Spouse No. og en spillebetingelse, eller fjern begge.");
  if (Number(memberNo) === spouseNo) throw new Error("Et medlem kan ikke v\xE6lge sig selv som partner.");
  if (members.filter((p) => Number(p.memberNo) === spouseNo).length !== 1)
    throw new Error("Partnerens medlemsnummer skal findes entydigt blandt medlemmerne.");
  return { spouseNo, spouseMode };
}

// lib/member-spouse.ts
import { and as and6, eq as eq7, sql as sql5 } from "drizzle-orm";
var active = sql5`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id=${players.id} AND closed_at IS NULL)`;
async function findSpouses(query2, selfId) {
  const value = String(query2 ?? "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("da-DK");
  if (value.length > 100 || (value.match(/\p{L}/gu) ?? []).length < 3) return [];
  const rows = await getDb().select({ id: players.id, name: players.name, memberNo: players.memberNo }).from(players).where(active);
  return rows.filter((p) => p.id !== selfId && /^\d+$/.test(p.memberNo) && Number.isSafeInteger(Number(p.memberNo)) && Number(p.memberNo) > 0 && p.name.normalize("NFKC").toLocaleLowerCase("da-DK").includes(value)).sort((a, b) => a.name.localeCompare(b.name, "da")).slice(0, 20).map(({ id, name }) => ({ id, name }));
}
async function selectedSpouse(id, user) {
  if (id === null) return { spouseNo: null, spouseMode: null };
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || id === user.id) throw new Error("V\xE6lg en anden spiller fra s\xF8geresultaterne.");
  const [target] = await getDb().select({ memberNo: players.memberNo }).from(players).where(and6(eq7(players.id, id), active));
  if (!target || !/^\d+$/.test(target.memberNo)) throw new Error("Spilleren er ikke tilg\xE6ngelig. S\xF8g igen.");
  return spouseSettings({ spouseNo: Number(target.memberNo), spouseMode: 1 }, user, user.memberNo, await getDb().select({ memberNo: players.memberNo }).from(players));
}
async function currentSpouse(spouseNo) {
  if (spouseNo == null) return null;
  const rows = await getDb().select({ id: players.id, name: players.name }).from(players).where(and6(sql5`${players.memberNo} NOT GLOB '*[^0-9]*' AND CAST(${players.memberNo} AS INTEGER)=${spouseNo}`, active));
  return rows.length === 1 ? rows[0] : null;
}

// lib/ranking.ts
var SELF_LEVELS = ["A", "AB", "B", "BC", "C", "Begynder"];
function isSelfLevel(value) {
  return typeof value === "string" && SELF_LEVELS.some((level) => level === value);
}
var LEVEL_SCORE = {
  A: 4,
  "A-": 4,
  AB: 3,
  "B+": 3,
  B: 2,
  "B-": 2,
  BC: 1,
  "C+": 1,
  C: 1,
  "C-": 1,
  BEGYNDER: 1
};
function levelScore(value) {
  const normalized = value.trim().toUpperCase();
  if (Object.hasOwn(LEVEL_SCORE, normalized)) return LEVEL_SCORE[normalized];
  if (normalized.includes("A")) return 3;
  if (normalized.includes("B")) return 2;
  if (normalized.includes("C")) return 1;
  return NaN;
}

// lib/profile.ts
function profileValues(body) {
  const firstName = String(body.firstName ?? "").trim();
  const lastName = String(body.lastName ?? "").trim();
  const memberNo = String(body.memberNo ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const selfLevel = String(body.level ?? "").trim();
  const gender = body.gender;
  if (gender !== "M" && gender !== "K") throw new Error("V\xE6lg k\xF8n: M (mand) eller K (kvinde).");
  if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100)
    throw new Error("Angiv fornavn og efternavn (h\xF8jst 100 tegn hver).");
  if (!memberNo || memberNo.length > 30) throw new Error("Angiv et gyldigt medlemsnummer.");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error("Angiv en gyldig e-mailadresse.");
  if (!isSelfLevel(selfLevel)) throw new Error("V\xE6lg egen ranking: A, AB, B, BC, C eller Begynder.");
  const telephone = {};
  for (const field of ["emailVisible", "phoneVisible"]) {
    if (body[field] === void 0) continue;
    if (typeof body[field] !== "boolean") throw new Error("M\xE5 vises skal v\xE6re valgt eller fravalgt.");
    telephone[field] = body[field];
  }
  if (body.phone !== void 0) {
    const phone = String(body.phone).trim();
    if (!/^[0-9]*$/.test(phone) || phone.length > 15) throw new Error("Telefonnummer skal v\xE6re kun cifre uden landekode (h\xF8jst 15 cifre).");
    telephone.phone = phone;
  }
  if (body.phoneCountryCode !== void 0) {
    const code = String(body.phoneCountryCode).trim();
    if (!/^\+[1-9][0-9]{0,2}$/.test(code)) throw new Error("Angiv en landekode, fx +45 for Danmark.");
    telephone.phoneCountryCode = code;
  }
  const birthFields = {};
  if (body.birthYear !== void 0) {
    const birthYear = body.birthYear === "" || body.birthYear === null ? null : Number(body.birthYear);
    if (birthYear !== null && (!/^\d{4}$/.test(String(body.birthYear)) || !Number.isInteger(birthYear) || birthYear < 1940 || birthYear > currentYear() - 16))
      throw new Error(`F\xF8dsels\xE5r skal v\xE6re fra 1940 til ${currentYear() - 16} eller v\xE6re tomt.`);
    birthFields.birthYear = birthYear;
  }
  return { firstName, lastName, name: `${firstName} ${lastName}`, memberNo, email, selfLevel, gender, ...telephone, ...birthFields };
}

// lib/signup.ts
function signupSelectionError(selected, hours) {
  if (hours === 0) return null;
  const starts = [...new Set(selected)].map((time2) => {
    const [h, m] = time2.split(":").map(Number);
    return h * 60 + m;
  }).sort((a, b) => a - b);
  const minimum = hours * 2;
  const missing = minimum - starts.length;
  if (missing > 0) return `V\xE6lg gerne mindst ${missing} ${missing === 1 ? "tid" : "tider"} mere, s\xE5 vi har lidt fleksibilitet til at finde den bedste kamp til dig.
Du har valgt ${starts.length} af mindst ${minimum} tider.`;
  let count2 = 0, nextStart = -Infinity;
  for (const start of starts) if (start >= nextStart) {
    count2++;
    nextStart = start + 60;
  }
  return count2 < hours ? `Du \xF8nsker ${hours} timer. V\xE6lg mindst ${hours} tider, som ikke overlapper. Hver kamp varer 1 time.` : null;
}
function signupInput(body, times) {
  const nHours = body.nHours ?? body.requestedHours;
  const szPossible = body.szPossible ?? body.availability;
  const canonical = "nHours" in body || "szPossible" in body || "nPossible" in body;
  const nPossible = canonical ? body.nPossible : Array.isArray(szPossible) ? szPossible.length : void 0;
  if (typeof nHours !== "number" || !Number.isInteger(nHours) || nHours < 0 || nHours > 3)
    throw new Error("Antal timer skal v\xE6re et heltal fra 0 til 3.");
  if (!Array.isArray(szPossible) || szPossible.some((time2) => typeof time2 !== "string" || !times.includes(time2)))
    throw new Error("V\xE6lg gyldige starttidspunkter.");
  if (typeof nPossible !== "number" || !Number.isInteger(nPossible) || nPossible !== szPossible.length)
    throw new Error("Antal mulige tidspunkter skal svare til listen af tider.");
  if (new Set(szPossible).size !== szPossible.length)
    throw new Error("Et starttidspunkt m\xE5 kun v\xE6lges \xE9n gang.");
  const selectionError = signupSelectionError(szPossible, nHours);
  if (selectionError) throw new Error(selectionError);
  return { nHours, nPossible, szPossible: [...szPossible].sort() };
}
function signupFields(row) {
  if (!row || row.status === "cancelled") return { nHours: 0, nPossible: 0, szPossible: [] };
  if (row.requestedHours === null) throw new Error("Enkel tilmelding har ingen time\xF8nsker.");
  const szPossible = JSON.parse(row.availability);
  return { nHours: row.requestedHours, nPossible: szPossible.length, szPossible };
}
function noSignup(eventId, playerId) {
  return { id: null, eventId, playerId, signupOrder: null, status: "not_registered", requestedHours: 0, availability: "[]", ...signupFields(null) };
}

// lib/replacement-candidates.ts
var normalize = (name) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("da-DK");
var minutes3 = (time2) => {
  const [h, m] = time2.split(/[:.]/).map(Number);
  return h * 60 + m;
};
var label = (time2) => `${String(Math.floor(time2 / 60)).padStart(2, "0")}:${String(time2 % 60).padStart(2, "0")}`;
function replacementCandidates(userId, members, signups2, imported, stored) {
  const byName = /* @__PURE__ */ new Map();
  for (const member of members) {
    const key = normalize(member.name);
    byName.set(key, [...byName.get(key) ?? [], member.id]);
  }
  const ambiguous = new Set(members.filter((m) => (byName.get(normalize(m.name))?.length ?? 0) > 1).map((m) => m.id));
  if (imported.length && ambiguous.has(userId)) return [];
  const slots = imported.length ? imported.map((row) => ({ start: minutes3(row.A), end: minutes3(row.B), ids: ["D", "E", "F", "G"].flatMap((key) => byName.get(normalize(row[key] ?? "")) ?? []) })) : stored.map((match) => ({ start: minutes3(match.startTime), end: minutes3(match.startTime) + 60, ids: JSON.parse(match.playerIds) }));
  const own = slots.filter((slot) => slot.ids.includes(userId));
  if (!own.length) return [];
  return signups2.flatMap((signup) => {
    if (signup.requestedHours === null) return [];
    if (signup.playerId === userId || !["active", "waitlist"].includes(signup.status) || imported.length && ambiguous.has(signup.playerId)) return [];
    const member = members.find((m) => m.id === signup.playerId);
    if (!member) return [];
    const assignedSlots = slots.filter((slot) => slot.ids.includes(member.id));
    const assigned = assignedSlots.reduce((hours, slot) => hours + (slot.end - slot.start) / 60, 0);
    if (signup.requestedHours <= assigned) return [];
    const available = own.filter((slot) => !assignedSlots.some((other) => other.start < slot.end && slot.start < other.end));
    const times = [...new Set(available.sort((a, b) => a.start - b.start).map((slot) => `${label(slot.start)}\u2013${label(slot.end)}`))];
    return times.length ? [{ ...member, requested: signup.requestedHours, assigned, times }] : [];
  }).sort((a, b) => a.assigned - b.assigned || a.name.localeCompare(b.name, "da"));
}

// lib/member-visibility.ts
function visibleMember(member) {
  const { pinHash, age, spouseNo, spouseMode, christinRanking, crReviewedAt, adminLevel, ...publicFields } = member;
  void pinHash;
  void age;
  return member.role === "admin" ? { ...publicFields, spouseNo, spouseMode, christinRanking, crReviewedAt, adminLevel } : publicFields;
}

// lib/initial-cr.ts
var INITIAL_CR = {
  A: 2,
  "A-": 3,
  AB: 4,
  B: 5,
  "B+": 4,
  "B-": 6,
  BC: 7,
  "C+": 7,
  C: 8,
  "C-": 9,
  BEGYNDER: 9
};
function initialCr(value) {
  const normalized = value.trim().toUpperCase();
  if (Object.hasOwn(INITIAL_CR, normalized)) return INITIAL_CR[normalized];
  if (normalized.includes("A")) return 4;
  if (normalized.includes("B")) return 6;
  if (normalized.includes("C")) return 8;
  return null;
}

// lib/export-signups.ts
function buildSignupExportRows(rows) {
  const header = [
    "Medlemsnr.",
    "Fornavn Efternavn",
    "Medlems-k\xF8n",
    "CR",
    "nHours",
    "nPossible",
    "slot_1",
    "slot_2",
    "slot_3",
    "slot_4",
    "slot_5",
    "szPossible"
  ];
  const output = [header];
  for (const row of rows) {
    const availability = Array.isArray(row.availability) ? row.availability : [];
    const slots = Array.from({ length: 5 }, (_, index2) => String(availability[index2] ?? ""));
    const fullName = [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
    const gender = row.gender ?? "";
    output.push([
      String(row.memberNo),
      String(fullName),
      String(gender),
      row.christinRanking == null ? "" : String(row.christinRanking),
      String(row.requestedHours),
      String(availability.length),
      ...slots,
      String(availability.join(";"))
    ]);
  }
  return output;
}

// app/api/app/route.ts
var dynamic = "force-dynamic";
async function saveMemberProfile(request, actor, target, values, currentPin) {
  const db2 = getDb();
  const emailChanged = values.email !== void 0 && values.email !== target.email.trim().toLowerCase();
  if (!emailChanged) {
    await db2.update(players).set(values).where(eq8(players.id, target.id));
    return null;
  }
  const limited = await authRateLimit(request, "login", actor.memberNo);
  if (limited) return limited;
  if (!await verifyPin(String(currentPin ?? ""), actor.pinHash)) return Response.json({ error: "Bekr\xE6ft \xE6ndringen af e-mail med din egen kode." }, { status: 403 });
  await db2.batch([
    db2.update(players).set(values).where(eq8(players.id, target.id)),
    db2.delete(sessions).where(eq8(sessions.playerId, target.id)),
    db2.delete(pinResetTokens).where(eq8(pinResetTokens.playerId, target.id))
  ]);
  if (target.id === actor.id) await createSession(actor.id, actor.role === "admin" ? (await mfaCredential(actor.id))?.version : void 0);
  return null;
}
function parseImportedKampplan(raw) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeKampplanRows(parsed);
  } catch {
    return [];
  }
}
async function eventFirstMatchAt(event) {
  const stored = await getDb().select({ startTime: matches.startTime }).from(matches).where(eq8(matches.eventId, event.id));
  const imported = parseImportedKampplan(event.importedKampplan);
  const starts = imported.length ? imported.map((row) => String(row.A)) : stored.map((row) => row.startTime);
  return firstMatchInstant(event.date, starts.length ? starts : (await loadPlaySchedule()).times);
}
async function loadRegistrationDefaults() {
  const [stored] = await getDb().select().from(registrationDefaults).where(eq8(registrationDefaults.id, 1)).limit(1);
  return stored ? parseRegistrationDefaults(stored) : initialRegistrationDefaults;
}
async function weeklyState(storedEvent) {
  const db2 = getDb();
  const user = await currentPlayer();
  const profileUser = user ? { ...visibleMember(user), spouse: await currentSpouse(user.spouseNo) } : null;
  const event = storedEvent ? { ...storedEvent, importedKampplan: user?.role === "admin" || storedEvent.status === "published" ? storedEvent.importedKampplan : "" } : null;
  const isOpen = event ? registrationIsOpen(event) : false;
  const importedMatches = event && (user?.role === "admin" || event.status === "published") ? parseImportedKampplan(event.importedKampplan) : [];
  const forbiddenMemberPairs = isSuperAdmin(user) ? await loadForbiddenPairs() : void 0;
  const defaultWeights = isSuperAdmin(user) ? await loadOptimizerDefaults() : void 0;
  const { courtOrder, playTimes, timeGroups, times, slots } = await loadPlaySchedule();
  let optimizerWeights = isSuperAdmin(user) && event ? await loadEventOptimizerWeights(event.id) : void 0;
  let adminPlanScores;
  if (isSuperAdmin(user) && importedMatches.length && event) {
    const raw = JSON.parse(event.importedKampplan);
    try {
      if (raw[0]?._optimizerWeights) optimizerWeights = parseAlgorithmWeights(raw[0]._optimizerWeights);
    } catch {
    }
    if (raw[0]?._optimizerWeights?.FactorOpponentThisWeek !== void 0 && raw.length === importedMatches.length && raw.every((row) => Number.isSafeInteger(row._optimizerScore))) {
      adminPlanScores = raw.map((row) => row._optimizerScore);
    } else {
      adminPlanScores = importedMatches.map(() => null);
      try {
        const { input, names: names2 } = await loadOptimizerInput(event.id, optimizerWeights ?? {}, true);
        const resolveName = (name) => {
          const normalized = (s) => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("da-DK");
          const ids = [...names2].filter(([, value]) => normalized(value) === normalized(name)).map(([id]) => id);
          if (ids.length !== 1 || !input.players.some((p) => p.id === ids[0])) throw new Error("Ukendt spiller");
          return ids[0];
        };
        const resolvedPlan = importedMatches.map((row) => {
          try {
            return {
              court: Number(row.C.replace(/\D/g, "")),
              startTime: row.A.replace(".", ":"),
              team1: [row.D, row.E].filter(Boolean).map(resolveName),
              team2: [row.F, row.G].filter(Boolean).map(resolveName)
            };
          } catch {
            return null;
          }
        });
        const completePlan = resolvedPlan.filter((row) => row !== null);
        adminPlanScores = resolvedPlan.map((row) => {
          try {
            return row ? scoreMatch(row, input, completePlan).score : null;
          } catch {
            return null;
          }
        });
      } catch {
      }
    }
  }
  if (event && !isSuperAdmin(user) && event.importedKampplan) event.importedKampplan = JSON.stringify(importedMatches);
  if (!user) return { authenticated: false, event, isOpen, times, timeGroups, slots, playTimes, courtOrder, importedMatches };
  const defaults = user.role === "admin" ? await loadRegistrationDefaults() : void 0;
  const optimizerPriorities = isSuperAdmin(user) ? await loadOptimizerPriorities() : void 0;
  const optimizerResources = isSuperAdmin(user) ? await loadOptimizerResources() : void 0;
  const calendarDates = await db2.select({ id: events.id, date: events.date, status: events.status, isTest: events.isTest, testActive: events.testActive }).from(events).where(and7(eq8(events.arrangementId, defaultArrangementId), eq8(events.archived, false))).orderBy(asc4(events.date));
  const allPlayers = user.role === "admin" ? await db2.select({ id: players.id, memberNo: players.memberNo, name: players.name, firstName: players.firstName, lastName: players.lastName, email: players.email, phone: players.phone, phoneCountryCode: players.phoneCountryCode, emailVisible: players.emailVisible, phoneVisible: players.phoneVisible, christinRanking: players.christinRanking, crReviewedAt: players.crReviewedAt, spouseNo: players.spouseNo, spouseMode: players.spouseMode, createdAt: players.createdAt, birthYear: players.birthYear, gender: players.gender, selfLevel: players.selfLevel, adminLevel: players.adminLevel, role: players.role, suspendedEventId: players.suspendedEventId }).from(players).where(sql6`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id = ${players.id} AND closed_at IS NULL)`).orderBy(asc4(players.name)) : [];
  if (!event) return { authenticated: true, user: profileUser, event: null, isOpen: false, times, timeGroups, slots, playTimes, courtOrder, calendarDates, registeredMembers: [], importedMatches: [], players: allPlayers.map((p) => ({ ...p, isSuperAdmin: isSuperAdmin(p) })), optimizerDescriptions: isSuperAdmin(user) ? optimizerHelp : void 0, forbiddenMemberPairs, optimizerDefaults: defaultWeights, optimizerResources, optimizerPriorities, registrationDefaults: defaults };
  const registeredMembers = await db2.select({ id: players.id, name: players.name }).from(signups).innerJoin(players, eq8(players.id, signups.playerId)).where(and7(eq8(signups.eventId, event.id), eq8(signups.status, "active"), gt(signups.requestedHours, 0))).orderBy(asc4(players.name));
  const firstMatchAt = await eventFirstMatchAt(storedEvent);
  const signup = (await db2.select().from(signups).where(and7(eq8(signups.eventId, event.id), eq8(signups.playerId, user.id))).limit(1))[0] ?? null;
  const eventMatches = user.role === "admin" || event.status === "published" ? await db2.select().from(matches).where(eq8(matches.eventId, event.id)).orderBy(asc4(matches.startTime), asc4(matches.court)) : [];
  const eventSignups = user.role === "admin" ? await db2.select({ signup: signups, player: { id: players.id, name: players.name, memberNo: players.memberNo, gender: players.gender, selfLevel: players.selfLevel, adminLevel: players.adminLevel } }).from(signups).innerJoin(players, eq8(players.id, signups.playerId)).where(eq8(signups.eventId, event.id)).orderBy(asc4(signups.createdAt)) : [];
  const signupByPlayer = new Map(eventSignups.map((row) => [row.player.id, row.signup]));
  const memberSignups = allPlayers.map((player) => {
    const row = signupByPlayer.get(player.id);
    return { player, signup: row ? { ...row, ...signupFields(row) } : noSignup(event.id, player.id) };
  }).sort((a, b) => (a.signup.nHours > 0 ? a.signup.signupOrder ?? Infinity : Infinity) - (b.signup.nHours > 0 ? b.signup.signupOrder ?? Infinity : Infinity));
  const signupHistory = user.role === "admin" ? await db2.select({
    signup: { id: signups.id, availability: signups.availability, requestedHours: signups.requestedHours, status: signups.status, createdAt: signups.createdAt, signupOrder: signups.signupOrder },
    player: { id: players.id, name: players.name, memberNo: players.memberNo, gender: players.gender, selfLevel: players.selfLevel, adminLevel: players.adminLevel, christinRanking: players.christinRanking },
    event: { id: events.id, date: events.date, status: events.status }
  }).from(signups).innerJoin(players, eq8(players.id, signups.playerId)).innerJoin(events, eq8(events.id, signups.eventId)).where(and7(eq8(events.arrangementId, event.arrangementId), ne3(signups.eventId, event.id))).orderBy(desc2(events.date), asc4(signups.signupOrder), asc4(signups.id)) : [];
  const waitlist = await db2.select({
    id: players.id,
    name: players.name,
    email: sql6`CASE WHEN ${players.emailVisible} = 1 THEN ${players.email} ELSE '' END`,
    level: players.selfLevel,
    availability: signups.availability
  }).from(signups).innerJoin(players, eq8(players.id, signups.playerId)).where(and7(eq8(signups.eventId, event.id), eq8(signups.status, "waitlist"))).orderBy(asc4(signups.createdAt));
  const memberNames = await db2.select({ id: players.id, name: players.name, firstName: players.firstName }).from(players);
  const normalizeContactName = (name) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("da-DK");
  const planNames = new Set(importedMatches.flatMap((row) => ["D", "E", "F", "G"].map((key) => normalizeContactName(String(row[key] ?? "")))).filter(Boolean));
  const planIds = new Set(eventMatches.flatMap((match) => JSON.parse(match.playerIds)));
  const contactRows = user.role === "admin" || event.status === "published" ? await db2.select({ id: players.id, name: players.name, email: players.email, phone: players.phone, phoneCountryCode: players.phoneCountryCode, emailVisible: players.emailVisible, phoneVisible: players.phoneVisible }).from(players) : [];
  const planContacts = contactRows.filter((player) => planIds.has(player.id) || planNames.has(normalizeContactName(player.name))).map(visiblePlanContact);
  const replacementSignups = event.status === "published" ? await db2.select({ playerId: signups.playerId, status: signups.status, requestedHours: signups.requestedHours }).from(signups).innerJoin(players, eq8(players.id, signups.playerId)).where(and7(eq8(signups.eventId, event.id), sql6`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id = ${players.id} AND closed_at IS NULL)`)) : [];
  const replacements = event.status === "published" ? replacementCandidates(user.id, memberNames, replacementSignups, importedMatches, eventMatches).flatMap((candidate) => {
    const person = contactRows.find((player) => player.id === candidate.id);
    return person ? [{ ...candidate, contact: visiblePlanContact(person) }] : [];
  }) : [];
  const names = user.role === "admin" ? memberNames : memberNames.filter((player) => player.id === user.id || planIds.has(player.id) || planNames.has(normalizeContactName(player.name)));
  const namesById = new Map(memberNames.map((player) => [player.id, player.name]));
  const substitutionRows = await db2.select().from(substitutions).where(eq8(substitutions.eventId, event.id)).orderBy(desc2(substitutions.updatedAt));
  const substitutionsForUser = substitutionRows.filter((item) => user.role === "admin" || item.outgoingPlayerId === user.id).map((item) => ({
    ...item,
    outgoingName: namesById.get(item.outgoingPlayerId) ?? "Ukendt spiller",
    replacementName: item.replacementPlayerId ? namesById.get(item.replacementPlayerId) ?? "Ukendt spiller" : null
  }));
  const requestRows = await db2.select({ request: matchRequests, creatorName: players.name }).from(matchRequests).innerJoin(players, eq8(players.id, matchRequests.creatorPlayerId)).where(eq8(matchRequests.eventId, event.id));
  const requests = requestRows.filter(({ request }) => request.creatorPlayerId === user.id || JSON.parse(request.invitedMemberNos).includes(user.memberNo)).map(({ request, creatorName }) => ({ id: request.id, creatorName, status: request.status, isCreator: request.creatorPlayerId === user.id, isInvited: JSON.parse(request.invitedMemberNos).includes(user.memberNo), accepted: JSON.parse(request.acceptedPlayerIds).includes(user.id), acceptedCount: JSON.parse(request.acceptedPlayerIds).length }));
  return { authenticated: true, user: profileUser, event, isOpen, firstMatchAt, times, timeGroups, slots, playTimes, courtOrder, calendarDates, registeredMembers, importedMatches, optimizerWeights, adminPlanScores, signup: signup ? { ...signup, ...signupFields(signup) } : noSignup(event.id, user.id), matches: event.status === "published" ? eventMatches : [], adminMatches: user.role === "admin" ? eventMatches : [], players: allPlayers.map((p) => ({ ...p, isSuperAdmin: isSuperAdmin(p) })), signups: memberSignups, signupHistory: signupHistory.map((row) => ({ ...row, signup: { ...row.signup, ...signupFields(row.signup) } })), waitlist, names, planContacts, replacements, requests, optimizerDescriptions: isSuperAdmin(user) ? optimizerHelp : void 0, forbiddenMemberPairs, optimizerDefaults: defaultWeights, optimizerResources, optimizerPriorities, registrationDefaults: defaults, substitutions: substitutionsForUser };
}
async function readState(query2 = new URLSearchParams()) {
  const context = await resolveArrangementContext(query2);
  if (context.arrangement.format === "new_year") {
    const user = await currentPlayer();
    const profile = user ? { ...visibleMember(user), spouse: await currentSpouse(user.spouseNo) } : null;
    return tournamentState(context, user, profile);
  }
  return {
    ...await weeklyState(context.event),
    arrangement: context.arrangement,
    arrangements: await getDb().select().from(arrangements).orderBy(asc4(arrangements.id))
  };
}
async function GET(request) {
  try {
    return Response.json(await readState(request ? new URL(request.url).searchParams : void 0));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Appen kunne ikke indl\xE6ses" }, { status: error instanceof ArrangementContextError ? 400 : 500 });
  }
}
var sharedActions = /* @__PURE__ */ new Set([
  "logout_all",
  "mfa_forget_devices",
  "mfa_reset_admin",
  "mfa_replace",
  "update_birth_year",
  "lookup_spouse",
  "set_admin",
  "update_member",
  "update_profile",
  "delete_member",
  "send_test_email",
  "set_forbidden_pairs",
  "set_optimizer_priorities",
  "set_optimizer_resources",
  "set_optimizer_defaults",
  "set_event_optimizer_weights",
  "set_court_order",
  "set_play_times",
  "set_registration_defaults",
  "approve_cr",
  "set_cr"
]);
async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: "Ugyldigt kald." }, { status: 403 });
  try {
    const query2 = new URL(request.url).searchParams;
    const state = () => readState(query2);
    const db2 = getDb();
    const body = await request.json();
    const action = String(body.action ?? "");
    if (action === "feedback") return Response.json({ error: "Feedback er ikke tilg\xE6ngelig endnu." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    if (action === "login" || action === "request_pin_reset" || action === "reset_pin") {
      const limited = await authRateLimit(request, action, String(body.memberNo ?? ""));
      if (limited) return limited;
    }
    if (action === "request_pin_reset") {
      const memberNo = String(body.memberNo ?? "").trim();
      if (!memberNo) return Response.json({ error: "Angiv dit medlemsnummer." }, { status: 400 });
      const [player] = await db2.select().from(players).where(eq8(players.memberNo, memberNo)).limit(1);
      if (!player || await closed(player.id) || !player.email.trim()) return Response.json({ ok: true });
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
      const tokenHash = await hashToken(token);
      await db2.insert(pinResetTokens).values({ playerId: player.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1e3).toISOString() });
      const link = `https://aabenbaneaften.dk/?reset=${token}`;
      try {
        await sendEmail({
          to: player.email,
          subject: "V\xE6lg en ny PIN-kode til \xC5ben Bane Aften",
          text: `Du har bedt om en ny PIN-kode. \xC5bn dette link for at v\xE6lge en ny kode: ${link}
Linket kan bruges \xE9n gang og udl\xF8ber om 30 minutter. Hvis du ikke har bedt om dette, kan du ignorere e-mailen.`,
          html: `<p>Du har bedt om en ny PIN-kode til \xC5ben Bane Aften.</p><p><a href="${link}">V\xE6lg en ny PIN-kode</a></p><p>Linket kan bruges \xE9n gang og udl\xF8ber om 30 minutter. Hvis du ikke har bedt om dette, kan du ignorere e-mailen.</p>`
        });
      } catch (error) {
        if (!(error instanceof EmailDeliveryError && error.uncertain)) await db2.delete(pinResetTokens).where(eq8(pinResetTokens.tokenHash, tokenHash));
        return Response.json({ error: "E-mailen kunne ikke sendes. Pr\xF8v igen senere eller kontakt aabenbaneaften@hik.dk" }, { status: 502 });
      }
      return Response.json({ ok: true });
    } else if (action === "reset_pin") {
      const token = String(body.token ?? ""), pin = String(body.pin ?? "");
      if (!/^\d{4,8}$/.test(pin)) return Response.json({ error: "V\xE6lg en PIN-kode p\xE5 4\u20138 cifre." }, { status: 400 });
      if (pin !== String(body.confirmPin ?? "")) return Response.json({ error: "De to PIN-koder stemmer ikke overens." }, { status: 400 });
      if (!/^[a-f0-9]{64}$/.test(token)) return Response.json({ error: "Reset-linket er ugyldigt eller udl\xF8bet. Bestil et nyt link." }, { status: 400 });
      const tokenHash = await hashToken(token), pinHash = await hashPin(pin);
      const validToken = and7(eq8(pinResetTokens.tokenHash, tokenHash), gt(pinResetTokens.expiresAt, (/* @__PURE__ */ new Date()).toISOString()));
      const owner = db2.select({ id: pinResetTokens.playerId }).from(pinResetTokens).where(validToken);
      const [changed] = await db2.batch([
        db2.update(players).set({ pinHash }).where(sql6`${players.id} in (${owner})`).returning({ id: players.id }),
        db2.delete(sessions).where(sql6`${sessions.playerId} in (${owner})`),
        db2.delete(pinResetTokens).where(sql6`${pinResetTokens.playerId} in (${owner})`)
      ]);
      if (!changed.length) return Response.json({ error: "Reset-linket er ugyldigt eller udl\xF8bet. Bestil et nyt link." }, { status: 400 });
      return Response.json({ ok: true });
    } else if (action === "register") {
      if (body.privacyRead !== true && body.privacyRead !== "on") return Response.json({ error: "Kvitt\xE9r for l\xE6st privatlivsinformation." }, { status: 400 });
      if (body.privacyVersion !== PRIVACY_VERSION || (body.newsletter === true || body.newsletter === "on") && body.consentVersion !== CONSENT_VERSION) return Response.json({ error: "Informationen er opdateret. Genindl\xE6s siden." }, { status: 409 });
      const memberNo = String(body.memberNo ?? "").trim(), pin = String(body.pin ?? "");
      let profile;
      try {
        profile = profileValues(body);
      } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r profilen." }, { status: 400 });
      }
      if (!["M", "K"].includes(body.gender) || !/^\d{4,8}$/.test(pin)) return Response.json({ error: "V\xE6lg k\xF8n og en kode p\xE5 4\u20138 cifre." }, { status: 400 });
      const [existing] = await db2.select({ id: players.id }).from(players).where(eq8(players.memberNo, memberNo)).limit(1);
      if (existing) return Response.json({ error: "Medlemsnummeret er allerede oprettet. V\xE6lg \u201CLog ind\u201D og brug din personlige kode." }, { status: 409 });
      await registerWithPrivacy(db2.insert(players).values({ ...profile, christinRanking: initialCr(profile.selfLevel), gender: body.gender, role: "player", pinHash: await hashPin(pin) }).toSQL(), memberNo, body.newsletter === true || body.newsletter === "on");
      const [created] = await db2.select().from(players).where(eq8(players.memberNo, memberNo));
      await createSession(created.id);
      const warning = await sendWelcomeEmail(created.email, sendEmail);
      return NextResponse.json({ ...await state(), ...warning ? { warning } : {} });
    } else if (action === "mfa_verify") {
      const result = await finishMfa(request, String(body.code ?? "").trim(), body.remember === true);
      if (result.limited) return result.limited;
      await createSession(result.playerId, result.version);
      return Response.json({ ...await state(), recoveryCodes: result.recoveryCodes }, { headers: { "Cache-Control": "no-store" } });
    } else if (action === "login") {
      const [player] = await db2.select().from(players).where(eq8(players.memberNo, String(body.memberNo ?? "").trim())).limit(1);
      if (!player || await closed(player.id) || !await verifyPin(String(body.pin ?? ""), player.pinHash)) {
        await recordSecurityEvent("login_failed");
        return Response.json({ error: "Medlemsnummer eller pinkode er forkert eller ogs\xE5 mangler du at oprette din profil p\xE5 aabenbaneaften.dk." }, { status: 401 });
      }
      await destroySession();
      if (player.role === "admin") {
        const version = await trustedMfaVersion(player.id);
        if (!version) return Response.json(await beginMfa(player), { headers: { "Cache-Control": "no-store" } });
        await createSession(player.id, version);
      } else await createSession(player.id);
    } else if (action === "logout") {
      await destroySession();
      return Response.json({ ok: true });
    } else {
      const user = await currentPlayer({ touch: true });
      if (!user) return Response.json({ error: "Din session er udl\xF8bet. Log ind igen." }, { status: 401 });
      const context = await resolveArrangementContext(query2);
      if (context.arrangement.format === "new_year" && !sharedActions.has(action)) {
        try {
          const denied = await tournamentAction(context, user, body);
          return denied ?? NextResponse.json(await state());
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r turneringens oplysninger." }, { status: 400 });
        }
      }
      if (context.arrangement.format === "weekly" && ["configure_tournament", "simple_signup", "admin_simple_signup", "set_tournament_registration"].includes(action))
        return Response.json({ error: "V\xE6lg turneringens arbejdsomr\xE5de f\xF8rst." }, { status: 409 });
      if (context.arrangement.format === "weekly" && query2.has("eventId") && !sharedActions.has(action)) {
        const current = await ensureEvent();
        if (!current || current.id !== context.event?.id) return Response.json({ error: "Spillerunden er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
      }
      if (action === "logout_all") {
        await destroyAllSessions(user.id);
        return Response.json({ ok: true });
      }
      if (action === "mfa_forget_devices") {
        await forgetTrustedDevices(user.id);
        return Response.json({ ok: true });
      }
      if (action === "mfa_reset_admin") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin kan nulstille en anden Admins 2FA." }, { status: 403 });
        if (!Number.isSafeInteger(body.playerId) || body.playerId < 1 || body.playerId === user.id) return Response.json({ error: "V\xE6lg en anden administrator." }, { status: 400 });
        if (body.identityConfirmed !== true) return Response.json({ error: "Bekr\xE6ft, at du har kontrolleret administratorens identitet." }, { status: 400 });
        const [target] = await db2.select().from(players).where(eq8(players.id, body.playerId)).limit(1);
        if (!target || target.role !== "admin" || await closed(target.id)) return Response.json({ error: "V\xE6lg en aktiv administrator." }, { status: 400 });
        const limited = await authRateLimit(request, "login", user.memberNo);
        if (limited) return limited;
        if (!await verifyPin(String(body.currentPin ?? ""), user.pinHash)) return Response.json({ error: "Din PIN-kode er forkert." }, { status: 403 });
        const denied = await resetOtherAdminMfa(request, user, target.id, String(body.code ?? "").trim());
        if (denied) return denied;
        return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      }
      if (action === "mfa_replace") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer bruger 2FA." }, { status: 403 });
        const limited = await authRateLimit(request, "login", user.memberNo);
        if (limited) return limited;
        if (!await verifyPin(String(body.currentPin ?? ""), user.pinHash)) return Response.json({ error: "Din PIN-kode er forkert." }, { status: 403 });
        const denied = await verifyCurrentMfa(request, user.id, String(body.code ?? "").trim());
        if (denied) return denied;
        const setup = await beginMfa(user, true);
        return Response.json(setup, { headers: { "Cache-Control": "no-store" } });
      }
      if (action === "update_birth_year") {
        const year = Number(body.birthYear);
        if (!/^\d{4}$/.test(String(body.birthYear)) || !birthYearOptions().includes(year)) return Response.json({ error: "V\xE6lg et gyldigt f\xF8dsels\xE5r." }, { status: 400 });
        await db2.update(players).set({ birthYear: year }).where(eq8(players.id, user.id));
        return NextResponse.json(await state());
      }
      if (action === "lookup_spouse") return Response.json({ members: await findSpouses(body.query, user.id) }, { headers: { "Cache-Control": "no-store" } });
      if (action === "set_admin") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin kan \xE6ndre administratoradgang." }, { status: 403 });
        const limited = await authRateLimit(request, "login", user.memberNo);
        if (limited) return limited;
        if (!await verifyPin(String(body.adminPin ?? ""), user.pinHash)) return Response.json({ error: "Bekr\xE6ft \xE6ndringen med din egen kode." }, { status: 403 });
        if (typeof body.makeAdmin !== "boolean" || !Number.isSafeInteger(body.playerId) || body.playerId < 1) return Response.json({ error: "Ugyldig rolle\xE6ndring." }, { status: 400 });
        const playerId = Number(body.playerId), makeAdmin = Boolean(body.makeAdmin);
        const [target] = await db2.select({ id: players.id, role: players.role }).from(players).where(eq8(players.id, playerId)).limit(1);
        if (!target) return Response.json({ error: "Spilleren findes ikke." }, { status: 404 });
        if (target.id === superAdminPlayerId()) return Response.json({ error: "SuperAdmin-adgangen kan ikke \xE6ndres her." }, { status: 403 });
        const [{ value: adminCount }] = await db2.select({ value: count() }).from(players).where(eq8(players.role, "admin"));
        if (makeAdmin && target.role !== "admin" && adminCount >= 4) return Response.json({ error: "Der kan h\xF8jst v\xE6re fire administratorer i alt." }, { status: 400 });
        if (!makeAdmin && playerId === user.id) return Response.json({ error: "Du kan ikke fjerne din egen administratoradgang." }, { status: 400 });
        if (!makeAdmin && target.role === "admin" && adminCount <= 1) return Response.json({ error: "Den sidste administrator kan ikke fjernes." }, { status: 400 });
        await db2.update(players).set({ role: makeAdmin ? "admin" : "player" }).where(eq8(players.id, playerId));
        if (target.role !== (makeAdmin ? "admin" : "player")) await recordSecurityEvent("role_changed", 1, { actorId: user.id, targetId: playerId, newRole: makeAdmin ? "admin" : "player" });
        return NextResponse.json(await state());
      }
      if (action === "admin_update_signup") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan rette andres tilmeldinger." }, { status: 403 });
        if (!Number.isSafeInteger(body.eventId) || !Number.isSafeInteger(body.signupId) || body.signupId < 1) return Response.json({ error: "Ugyldig tilmelding." }, { status: 400 });
        const event2 = await ensureEvent();
        if (!event2 || event2.id !== body.eventId) return Response.json({ error: "Spillerunden er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
        const [signup] = await db2.select().from(signups).where(and7(eq8(signups.id, body.signupId), eq8(signups.eventId, event2.id))).limit(1);
        if (!signup) return Response.json({ error: "Tilmeldingen findes ikke i denne runde." }, { status: 404 });
        if (signup.requestedHours === null) return Response.json({ error: "Denne tilmelding har ingen time\xF8nsker." }, { status: 409 });
        const expected = body.expected;
        if (!expected || expected.requestedHours !== signup.requestedHours || expected.availability !== signup.availability || expected.status !== signup.status)
          return Response.json({ error: "Tilmeldingen er \xE6ndret, siden vinduet blev \xE5bnet. Genindl\xE6s siden og \xE5bn den igen." }, { status: 409 });
        let input;
        try {
          input = signupInput(body, (await loadPlaySchedule()).times);
          if (input.nHours < 1) throw new Error("V\xE6lg 1\u20133 timer. Brug Status i listen til afbud.");
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r spille\xF8nskerne." }, { status: 400 });
        }
        const updated = await db2.update(signups).set({ requestedHours: input.nHours, availability: JSON.stringify(input.szPossible) }).where(and7(
          eq8(signups.id, signup.id),
          eq8(signups.eventId, event2.id),
          eq8(signups.requestedHours, signup.requestedHours),
          eq8(signups.availability, signup.availability),
          eq8(signups.status, signup.status),
          sql6`EXISTS (SELECT 1 FROM events WHERE id=${event2.id} AND status=${event2.status})`
        )).returning({ id: signups.id });
        if (!updated.length) return Response.json({ error: "Tilmeldingen eller runden blev \xE6ndret. Genindl\xE6s siden og pr\xF8v igen." }, { status: 409 });
        return NextResponse.json(await state());
      }
      if (action === "set_signup_status") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan \xE6ndre tilmeldingsstatus." }, { status: 403 });
        if (!["active", "waitlist", "cancelled"].includes(body.status)) return Response.json({ error: "V\xE6lg en gyldig status." }, { status: 400 });
        const signupId = Number(body.signupId);
        if (!Number.isSafeInteger(signupId) || signupId < 1) return Response.json({ error: "Medlemmet skal f\xF8rst angive timer og mulige tider." }, { status: 400 });
        const [signup] = await db2.select().from(signups).where(and7(
          eq8(signups.id, signupId),
          sql6`EXISTS (SELECT 1 FROM events WHERE id=${signups.eventId} AND arrangement_id=${defaultArrangementId})`
        )).limit(1);
        if (!signup) return Response.json({ error: "Tilmeldingen findes ikke." }, { status: 404 });
        if (body.status !== "cancelled" && (signup.requestedHours === null || signup.requestedHours < 1 || JSON.parse(signup.availability).length < signup.requestedHours)) return Response.json({ error: "Medlemmet skal f\xF8rst angive timer og mulige tider." }, { status: 400 });
        const changed = await db2.update(signups).set({ status: body.status }).where(and7(
          eq8(signups.id, signupId),
          body.status === "waitlist" ? sql6`EXISTS (SELECT 1 FROM events WHERE id=${signup.eventId} AND planning_in_progress=0)` : void 0
        )).returning({ id: signups.id });
        if (!changed.length) return Response.json({ error: planningMessage }, { status: 409 });
        return NextResponse.json(await state());
      }
      if (action === "delete_member" && user.role !== "admin") return Response.json({ error: "Kun administratorer har adgang." }, { status: 403 });
      if (action === "delete_member") return Response.json({ error: "Brug Privatliv & inaktive profiler til kontrolleret sletning." }, { status: 409 });
      if (action === "update_member") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan rette medlemmer." }, { status: 403 });
        const [target] = await db2.select().from(players).where(eq8(players.id, Number(body.playerId))).limit(1);
        if (!target || await closed(target.id)) return Response.json({ error: "Medlemmet findes ikke eller er lukket." }, { status: 404 });
        if (target.id === superAdminPlayerId() && !isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin kan \xE6ndre denne profil." }, { status: 403 });
        let profile;
        try {
          profile = profileValues({ ...body, memberNo: target.memberNo });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r medlemsoplysningerne." }, { status: 400 });
        }
        const cr = body.christinRanking;
        if (cr !== null && (typeof cr !== "number" || !Number.isInteger(cr) || cr < 1 || cr > 9)) return Response.json({ error: "CR skal v\xE6re et heltal fra 1 til 9 eller ikke vurderet." }, { status: 400 });
        let spouse;
        try {
          spouse = spouseSettings(body, target, target.memberNo, await db2.select({ memberNo: players.memberNo }).from(players));
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Ugyldig partner." }, { status: 400 });
        }
        const denied = await saveMemberProfile(request, user, target, { ...profile, ...spouse, christinRanking: cr, ...cr !== target.christinRanking ? { crReviewedAt: null } : {} }, body.currentPin);
        if (denied) return denied;
        return NextResponse.json(await state());
      }
      if (action === "update_profile") {
        if (body.spouseMode !== void 0 || body.spouseNo !== void 0) return Response.json({ error: "Spillebetingelsen kan kun \xE6ndres under Admin." }, { status: 403 });
        let profile;
        try {
          profile = profileValues({ ...body, memberNo: user.memberNo, gender: body.gender === void 0 ? user.gender : body.gender });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r profilen." }, { status: 400 });
        }
        let spouse = {};
        if (body.spousePlayerId !== void 0) {
          try {
            spouse = await selectedSpouse(body.spousePlayerId, user);
          } catch (error) {
            return Response.json({ error: error instanceof Error ? error.message : "V\xE6lg en gyldig spiller." }, { status: 400 });
          }
        }
        const denied = await saveMemberProfile(request, user, user, { ...profile, ...spouse }, body.currentPin);
        if (denied) return denied;
        return NextResponse.json(await state());
      }
      if (action === "send_test_email") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin kan sende testmail." }, { status: 403 });
        const recipient = user.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) return Response.json({ error: "Indtast en gyldig e-mailadresse." }, { status: 400 });
        await sendEmail({
          to: recipient,
          subject: "Test fra \xC5ben Bane Aften",
          text: "Dette er en testmail fra \xC5ben Bane Aften-appen. E-mailfunktionen virker.\n\nDette er ikke en officiel HIK-app, men et hj\xE6lpemiddel lavet af administratoren for \xC5ben Bane Aften. Kommentarer kan sendes til aabenbaneaften@hik.dk.",
          html: '<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17345c"><h1 style="font-size:22px">Test fra \xC5ben Bane Aften</h1><p>Dette er en testmail fra \xC5ben Bane Aften-appen.</p><p><strong>E-mailfunktionen virker.</strong></p><hr style="border:0;border-top:1px solid #d8e1ec;margin:24px 0"><p style="font-size:13px;color:#5b677a">Dette er ikke en officiel HIK-app, men et hj\xE6lpemiddel lavet af administratoren for \xC5ben Bane Aften. Kommentarer kan sendes til <a href="mailto:aabenbaneaften@hik.dk">aabenbaneaften@hik.dk</a>.</p></div>'
        });
        return NextResponse.json(await state());
      }
      if (action === "set_forbidden_pairs") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin har adgang." }, { status: 403 });
        let pairs;
        try {
          pairs = parseForbiddenPairs(body.pairs);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Ugyldige spillerpar." }, { status: 400 });
        }
        const members = await db2.select({ memberNo: players.memberNo }).from(players);
        const existing = await loadForbiddenPairs();
        const known = new Set(members.map((p) => p.memberNo));
        const retained = new Set(existing.map((pair) => JSON.stringify(pair)));
        if (pairs.some((pair) => !retained.has(JSON.stringify(pair)) && pair.some((no) => !known.has(no))))
          return Response.json({ error: "V\xE6lg eksisterende medlemmer." }, { status: 400 });
        await saveForbiddenPairs(pairs);
        return NextResponse.json(await state());
      }
      if (action === "set_optimizer_priorities") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin har adgang." }, { status: 403 });
        let weights;
        try {
          weights = JSON.stringify({ optimizerPriorities: parseOptimizerPriorities(body.optimizerPriorities) });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r prioriteringen." }, { status: 400 });
        }
        await db2.insert(optimizerDefaults).values({ id: 1, weights }).onConflictDoUpdate({ target: optimizerDefaults.id, set: { weights: sql6`json_patch(${optimizerDefaults.weights}, ${weights})` } });
        return NextResponse.json(await state());
      }
      if (action === "set_optimizer_resources") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin har adgang." }, { status: 403 });
        let weights;
        try {
          weights = JSON.stringify({ optimizerResources: parseOptimizerResources(body.optimizerResources) });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r CPU og tid." }, { status: 400 });
        }
        await db2.insert(optimizerDefaults).values({ id: 1, weights }).onConflictDoUpdate({ target: optimizerDefaults.id, set: { weights: sql6`json_patch(${optimizerDefaults.weights}, ${weights})` } });
        return NextResponse.json(await state());
      }
      if (action === "set_optimizer_defaults") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin har adgang." }, { status: 403 });
        let weights;
        try {
          weights = JSON.stringify(parseAlgorithmWeights(body.weights));
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r faktorerne." }, { status: 400 });
        }
        await db2.insert(optimizerDefaults).values({ id: 1, weights }).onConflictDoUpdate({ target: optimizerDefaults.id, set: { weights: sql6`json_patch(${optimizerDefaults.weights}, ${weights})` } });
        return NextResponse.json(await state());
      }
      if (action === "set_event_optimizer_weights") {
        if (!isSuperAdmin(user)) return Response.json({ error: "Kun SuperAdmin har adgang." }, { status: 403 });
        const eventId = Number(body.eventId);
        if (!Number.isSafeInteger(eventId) || eventId < 1) return Response.json({ error: "Ugyldig spillerunde." }, { status: 400 });
        const [target] = await db2.select({ id: events.id }).from(events).where(and7(eq8(events.id, eventId), eq8(events.arrangementId, context.arrangement.id))).limit(1);
        if (!target) return Response.json({ error: "Spillerunden findes ikke." }, { status: 404 });
        let parsed;
        try {
          parsed = parseAlgorithmWeights(body.weights);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r faktorerne." }, { status: 400 });
        }
        const path = `$.eventOptimizerWeights."${eventId}"`, weights = JSON.stringify(parsed);
        await db2.insert(optimizerDefaults).values({ id: 1, weights: JSON.stringify({ eventOptimizerWeights: { [eventId]: parsed } }) }).onConflictDoUpdate({ target: optimizerDefaults.id, set: { weights: sql6`json_set(${optimizerDefaults.weights}, ${path}, json(${weights}))` } });
        return NextResponse.json(await state());
      }
      if (action === "set_court_order" || action === "set_play_times") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer har adgang." }, { status: 403 });
        let weights;
        try {
          const current = await loadPlaySchedule();
          const courtOrder = action === "set_court_order" ? parseCourtOrder(body.courtOrder) : current.courtOrder;
          const playTimes = action === "set_play_times" ? parsePlayTimes(body.playTimes) : current.playTimes;
          buildPlaySchedule(courtOrder, playTimes);
          weights = JSON.stringify(action === "set_court_order" ? { courtOrder } : { playTimes });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r baner\xE6kkef\xF8lgen." }, { status: 400 });
        }
        await db2.insert(optimizerDefaults).values({ id: 1, weights }).onConflictDoUpdate({ target: optimizerDefaults.id, set: { weights: sql6`json_patch(${optimizerDefaults.weights}, ${weights})` } });
        return NextResponse.json(await state());
      }
      if (action === "set_registration_defaults") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer har adgang." }, { status: 403 });
        let defaults;
        try {
          defaults = parseRegistrationDefaults(body);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Invalid settings" }, { status: 400 });
        }
        await db2.insert(registrationDefaults).values({ id: 1, ...defaults }).onConflictDoUpdate({ target: registrationDefaults.id, set: defaults });
        return NextResponse.json(await state());
      }
      if (action === "add_date" || action === "remove_date") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan \xE6ndre datolisten." }, { status: 403 });
        if (action === "add_date") {
          if (!validDate(body.date)) return Response.json({ error: "V\xE6lg en gyldig dato." }, { status: 400 });
          const [existing] = await db2.select().from(events).where(and7(eq8(events.arrangementId, defaultArrangementId), eq8(events.date, body.date))).limit(1);
          if (existing && !existing.archived) return Response.json({ error: "Datoen findes allerede p\xE5 listen." }, { status: 409 });
          await db2.insert(events).values({ ...calendarEvent(body.date, await loadRegistrationDefaults()), arrangementId: defaultArrangementId }).onConflictDoUpdate({ target: [events.arrangementId, events.date], set: { archived: false } });
        } else {
          const [target] = await db2.select().from(events).where(and7(eq8(events.id, Number(body.eventId)), eq8(events.arrangementId, defaultArrangementId))).limit(1);
          if (!target || target.archived) return Response.json({ error: "Datoen findes ikke p\xE5 listen." }, { status: 404 });
          if (target.testActive) return Response.json({ error: "Afslut testfasen, f\xF8r du fjerner testrunden." }, { status: 409 });
          await db2.update(events).set({ archived: true }).where(eq8(events.id, target.id));
        }
        return NextResponse.json(await state());
      }
      if (action === "approve_cr" || action === "set_cr") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan godkende CR." }, { status: 403 });
        const cr = body.christinRanking;
        if (cr === null && action === "approve_cr" || cr !== null && (typeof cr !== "number" || !Number.isInteger(cr) || cr < 1 || cr > 9)) return Response.json({ error: "V\xE6lg CR fra 1 til 9 for at godkende." }, { status: 400 });
        const playerId = Number(body.playerId);
        if (!Number.isSafeInteger(playerId) || playerId < 1) return Response.json({ error: "Medlemmet findes ikke." }, { status: 404 });
        const changed = await db2.update(players).set({ christinRanking: cr, crReviewedAt: action === "approve_cr" ? (/* @__PURE__ */ new Date()).toISOString() : null }).where(and7(eq8(players.id, playerId), sql6`EXISTS (SELECT 1 FROM profile_privacy WHERE player_id = ${players.id} AND closed_at IS NULL)`)).returning({ id: players.id });
        if (!changed.length) return Response.json({ error: "Medlemmet findes ikke." }, { status: 404 });
        return NextResponse.json(await state());
      }
      const event = await ensureEvent();
      if (!event) return Response.json({ error: "Der er ingen kommende spilledage. En administrator skal tilf\xF8je en dato." }, { status: 409 });
      if (action === "export_signups") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan eksportere tilmeldinger." }, { status: 403 });
        const rows = await db2.select({
          memberNo: players.memberNo,
          firstName: players.firstName,
          lastName: players.lastName,
          email: players.email,
          gender: players.gender,
          christinRanking: players.christinRanking,
          availability: signups.availability,
          requestedHours: signups.requestedHours
        }).from(signups).innerJoin(players, eq8(players.id, signups.playerId)).where(and7(eq8(signups.eventId, event.id), eq8(signups.status, "active"))).orderBy(asc4(players.name));
        const exportRows = buildSignupExportRows(rows.map((row) => ({
          memberNo: String(row.memberNo),
          firstName: String(row.firstName ?? ""),
          lastName: String(row.lastName ?? ""),
          gender: row.gender ?? null,
          christinRanking: row.christinRanking ?? null,
          availability: (() => {
            try {
              return JSON.parse(row.availability ?? "[]");
            } catch {
              return [];
            }
          })(),
          requestedHours: Number(row.requestedHours ?? 0)
        })));
        const XLSX = await import("xlsx");
        const sheet = XLSX.utils.aoa_to_sheet(exportRows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, sheet, "Tilmeldinger");
        const mailRows = rows.map((row) => [
          [row.firstName, row.lastName].filter(Boolean).join(" ").trim(),
          row.email ?? ""
        ]);
        const mailSheet = XLSX.utils.aoa_to_sheet([
          ["Fornavn Efternavn", "E-mail", "Mailliste"],
          ...mailRows.length ? mailRows : [["", ""]]
        ]);
        mailSheet.C2 = {
          t: "s",
          // Excel requires the future-function prefix to recognize TEXTJOIN without adding @.
          f: '_xlfn.TEXTJOIN(",",TRUE,B2:B1000)',
          v: mailRows.slice(0, 999).map((row) => row[1]).filter(Boolean).join(",")
        };
        mailSheet["!cols"] = [{ wch: 32 }, { wch: 40 }, { wch: 60 }];
        XLSX.utils.book_append_sheet(workbook, mailSheet, "Mailliste");
        const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });
        return new Response(buffer, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": 'attachment; filename="AabenBane.xlsx"'
          }
        });
      }
      if (action === "remove_kampplan") {
        if (body.eventId !== void 0 && Number(body.eventId) !== event.id) return Response.json({ error: "Spillerunden er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan fjerne kampplanen." }, { status: 403 });
        await db2.batch([
          db2.delete(feedback).where(sql6`${feedback.matchId} IN (SELECT id FROM matches WHERE event_id = ${event.id})`),
          db2.delete(substitutions).where(eq8(substitutions.eventId, event.id)),
          db2.delete(matches).where(eq8(matches.eventId, event.id)),
          db2.update(events).set({ importedKampplan: "", status: "draft", publishedAt: null }).where(eq8(events.id, event.id))
        ]);
        return NextResponse.json(await state());
      }
      if (action === "import_kampplan") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan importere kampplanen." }, { status: 403 });
        const schedule = Array.isArray(body.schedule) ? body.schedule : [];
        if (!schedule.length) return Response.json({ error: "Der blev ikke fundet nogen kampe i Excel-arket." }, { status: 400 });
        const cleaned = normalizeKampplanRows(schedule);
        if (!cleaned.length) return Response.json({ error: "Kampplan-arket er tomt eller ikke l\xE6seligt." }, { status: 400 });
        await db2.batch([
          db2.delete(feedback).where(sql6`${feedback.matchId} IN (SELECT id FROM matches WHERE event_id = ${event.id})`),
          db2.delete(substitutions).where(eq8(substitutions.eventId, event.id)),
          db2.delete(matches).where(eq8(matches.eventId, event.id)),
          db2.update(events).set({ importedKampplan: JSON.stringify(cleaned), status: "draft", publishedAt: null }).where(eq8(events.id, event.id))
        ]);
        return NextResponse.json(await state());
      }
      if (action === "set_registration_schedule") {
        if (user.role !== "admin") return Response.json({ error: "Kun administratorer kan \xE6ndre tidsplanen." }, { status: 403 });
        if (Number(body.eventId) !== event.id) return Response.json({ error: "Spillerunden er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
        let schedule;
        try {
          schedule = registrationSchedule(body);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r tidsplanen." }, { status: 400 });
        }
        await db2.update(events).set({ ...schedule, registrationScheduleCustom: true }).where(eq8(events.id, event.id));
        return NextResponse.json(await state());
      }
      const registrationOpen = registrationIsOpen(event);
      if (["signup", "cancel_signup"].includes(action) && body.eventId !== void 0 && Number(body.eventId) !== event.id)
        return Response.json({ error: "Spillerunden er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
      if (event.planningInProgress && ["signup", "cancel_signup", "join_waitlist", "request_match", "accept_match_request", "lookup_member"].includes(action))
        return Response.json({ error: planningMessage }, { status: 400 });
      const [ownSignup] = ["signup", "cancel_signup"].includes(action) ? await db2.select().from(signups).where(and7(eq8(signups.eventId, event.id), eq8(signups.playerId, user.id))).limit(1) : [];
      if (["signup", "cancel_signup"].includes(action) && !canEditSignup(event, ownSignup))
        return Response.json({ error: "Du kan kun rette eller fjerne eksisterende \xF8nsker efter tilmeldingsfristen og indtil planl\xE6gningen starter." }, { status: 400 });
      const memberWriteGuard = sql6`EXISTS (SELECT 1 FROM events WHERE id=${event.id} AND planning_in_progress=0
        AND status=${event.status} AND registration_override=${event.registrationOverride}
        AND registration_opens_at=${event.registrationOpensAt} AND registration_closes_at=${event.registrationClosesAt})`;
      if (["request_match", "accept_match_request", "lookup_member"].includes(action) && !registrationOpen) return Response.json({ error: event.registrationOverride === "closed" ? "Tilmeldingen er lukket af administratoren." : `Tilmeldingen er lukket. Tidsplan: ${new Date(event.registrationOpensAt).toLocaleDateString("da-DK", { timeZone: "Europe/Copenhagen" }) + " kl. " + new Date(event.registrationOpensAt).toLocaleTimeString("en-GB", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} til ${new Date(event.registrationClosesAt).toLocaleDateString("da-DK", { timeZone: "Europe/Copenhagen" }) + " kl. " + new Date(event.registrationClosesAt).toLocaleTimeString("en-GB", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}.` }, { status: 400 });
      if (action === "join_waitlist") {
        if (Number(body.eventId) !== event.id) return Response.json({ error: "Spillerunden er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
        const [existingSignup] = await db2.select({ status: signups.status }).from(signups).where(and7(eq8(signups.eventId, event.id), eq8(signups.playerId, user.id))).limit(1);
        if (existingSignup?.status === "active") return Response.json({ error: "Du er allerede tilmeldt og kan ikke skifte til venteliste, n\xE5r tilmeldingen er lukket." }, { status: 400 });
        if (!waitlistIsOpen(event, await eventFirstMatchAt(event))) return Response.json({ error: "Ventelisten er kun \xE5ben efter tilmeldingsfristen, n\xE5r tilmeldingen er lukket, og f\xF8r f\xF8rste kamp." }, { status: 400 });
        let input;
        try {
          input = signupInput(body, (await loadPlaySchedule()).times);
          if (input.nHours < 1) throw new Error("V\xE6lg mindst 1 time.");
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r dine \xF8nsker." }, { status: 400 });
        }
        const changed = await db2.all(sql6`INSERT INTO signups(event_id,player_id,availability,requested_hours,status)
          SELECT ${event.id},${user.id},${JSON.stringify(input.szPossible)},${input.nHours},'waitlist' WHERE ${memberWriteGuard}
          ON CONFLICT(event_id,player_id) DO UPDATE SET availability=excluded.availability,requested_hours=excluded.requested_hours,status='waitlist'
          WHERE signups.status <> 'active' RETURNING id`);
        if (!changed.length) return Response.json({ error: "Planl\xE6gning eller tilmelding er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
        await activity(user.id, "booking");
        return NextResponse.json(await state());
      }
      if (action === "lookup_member") {
        const memberNo = String(body.memberNo ?? "").trim();
        if (!memberNo) return Response.json({ found: false, error: "Indtast et medlemsnummer." }, { status: 400 });
        if (memberNo === user.memberNo) return Response.json({ found: false, error: "Du skal ikke invitere dig selv." }, { status: 400 });
        const [member] = await db2.select({ name: players.name }).from(players).where(eq8(players.memberNo, memberNo)).limit(1);
        return Response.json(member ? { found: true, name: member.name } : { found: false, error: "Medlemsnummeret findes ikke i appen endnu. Spilleren skal f\xF8rst oprette en profil." });
      } else if (action === "signup") {
        await activity(user.id, "booking");
        let input;
        try {
          input = signupInput(body, (await loadPlaySchedule()).times);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Kontroll\xE9r dine tids\xF8nsker." }, { status: 400 });
        }
        const availability = input.szPossible, requestedHours = input.nHours;
        const changed = registrationOpen ? await db2.all(sql6`INSERT INTO signups(event_id,player_id,availability,requested_hours,status)
              SELECT ${event.id},${user.id},${JSON.stringify(availability)},${requestedHours},'active' WHERE ${memberWriteGuard}
              ON CONFLICT(event_id,player_id) DO UPDATE SET availability=excluded.availability,requested_hours=excluded.requested_hours,status='active' RETURNING id`) : await db2.update(signups).set({ availability: JSON.stringify(availability), requestedHours }).where(and7(eq8(signups.id, ownSignup.id), eq8(signups.status, ownSignup.status), sql6`${signups.requestedHours} IS ${ownSignup.requestedHours}`, eq8(signups.availability, ownSignup.availability), memberWriteGuard)).returning({ id: signups.id });
        if (!changed.length) return Response.json({ error: "Planl\xE6gning eller tilmelding er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
        await activity(user.id, "booking");
      } else if (action === "cancel_signup") {
        const changed = await db2.all(sql6`INSERT INTO signups(event_id,player_id,status,requested_hours,availability)
          SELECT ${event.id},${user.id},'cancelled',0,'[]' WHERE ${memberWriteGuard}
          ON CONFLICT(event_id,player_id) DO UPDATE SET status='cancelled',requested_hours=0,availability='[]' RETURNING id`);
        if (!changed.length) return Response.json({ error: "Planl\xE6gning eller tilmelding er \xE6ndret. Genindl\xE6s siden." }, { status: 409 });
      } else if (action === "request_match") {
        const invited = Array.from(new Set((body.memberNos ?? []).map((x) => String(x).trim()).filter(Boolean)));
        if (invited.length !== 3 || invited.includes(user.memberNo)) return Response.json({ error: "Angiv tre forskellige medlemsnumre." }, { status: 400 });
        for (const memberNo of invited) {
          const [member] = await db2.select({ id: players.id }).from(players).where(eq8(players.memberNo, memberNo)).limit(1);
          if (!member) return Response.json({ error: `Medlemsnummer ${memberNo} findes ikke i appen endnu. Spilleren skal f\xF8rst oprette en profil.` }, { status: 400 });
        }
        await db2.insert(matchRequests).values({ eventId: event.id, creatorPlayerId: user.id, invitedMemberNos: JSON.stringify(invited), acceptedPlayerIds: JSON.stringify([user.id]) });
      } else if (action === "accept_match_request") {
        const [req] = await db2.select().from(matchRequests).where(and7(eq8(matchRequests.id, Number(body.id)), eq8(matchRequests.eventId, event.id))).limit(1);
        if (!req || !JSON.parse(req.invitedMemberNos).includes(user.memberNo)) return Response.json({ error: "Invitationen findes ikke." }, { status: 404 });
        const accepted = Array.from(/* @__PURE__ */ new Set([...JSON.parse(req.acceptedPlayerIds), user.id]));
        await db2.update(matchRequests).set({ acceptedPlayerIds: JSON.stringify(accepted), status: accepted.length === 4 ? "ready" : "pending", completedAt: accepted.length === 4 ? (/* @__PURE__ */ new Date()).toISOString() : null }).where(eq8(matchRequests.id, req.id));
      } else if (action === "begin_substitute") {
        if (event.status !== "published") return Response.json({ error: "Afl\xF8serfunktionen \xE5bner, n\xE5r kampplanen er offentliggjort." }, { status: 400 });
        const [match] = await db2.select().from(matches).where(and7(eq8(matches.id, Number(body.matchId)), eq8(matches.eventId, event.id))).limit(1);
        if (!match || !JSON.parse(match.playerIds).includes(user.id)) return Response.json({ error: "Du st\xE5r ikke p\xE5 denne kamp." }, { status: 403 });
        await db2.insert(substitutions).values({ eventId: event.id, matchId: match.id, outgoingPlayerId: user.id, status: "searching", updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).onConflictDoUpdate({ target: [substitutions.matchId, substitutions.outgoingPlayerId], set: { replacementPlayerId: null, status: "searching", updatedAt: (/* @__PURE__ */ new Date()).toISOString() } });
      } else if (action === "mark_substitute_unresolved" || action === "resume_substitute_search") {
        const [item] = await db2.select().from(substitutions).where(and7(eq8(substitutions.matchId, Number(body.matchId)), eq8(substitutions.outgoingPlayerId, user.id), eq8(substitutions.eventId, event.id))).limit(1);
        if (!item) return Response.json({ error: "Afl\xF8sers\xF8gningen findes ikke." }, { status: 404 });
        await db2.update(substitutions).set({ status: action === "mark_substitute_unresolved" ? "unresolved" : "searching", updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).where(eq8(substitutions.id, item.id));
      } else if (action === "confirm_substitute") {
        const replacementPlayerId = Number(body.replacementPlayerId);
        const [item] = await db2.select().from(substitutions).where(and7(eq8(substitutions.matchId, Number(body.matchId)), eq8(substitutions.outgoingPlayerId, user.id), eq8(substitutions.eventId, event.id))).limit(1);
        const [match] = await db2.select().from(matches).where(and7(eq8(matches.id, Number(body.matchId)), eq8(matches.eventId, event.id))).limit(1);
        if (!item || !match || item.status === "replaced") return Response.json({ error: "Afl\xF8sers\xF8gningen er ikke aktiv." }, { status: 400 });
        const ids = JSON.parse(match.playerIds);
        if (!ids.includes(user.id)) return Response.json({ error: "Du st\xE5r ikke l\xE6ngere p\xE5 kampen." }, { status: 400 });
        const [replacement] = await db2.select().from(players).where(eq8(players.id, replacementPlayerId)).limit(1);
        const [replacementSignup] = await db2.select().from(signups).where(and7(eq8(signups.eventId, event.id), eq8(signups.playerId, replacementPlayerId), eq8(signups.status, "waitlist"))).limit(1);
        if (!replacement || !replacementSignup || !JSON.parse(replacementSignup.availability).includes(match.startTime)) return Response.json({ error: "Spilleren er ikke l\xE6ngere en mulig afl\xF8ser til dette tidspunkt." }, { status: 400 });
        const userLevel = user.adminLevel ?? user.selfLevel, replacementLevel = replacement.adminLevel ?? replacement.selfLevel;
        const levelDifference = Math.abs(levelScore(userLevel) - levelScore(replacementLevel));
        if (!Number.isFinite(levelDifference) || levelDifference > 1) return Response.json({ error: "Afl\xF8serens niveau ligger for langt fra dit eller kr\xE6ver vurdering." }, { status: 400 });
        const minutes4 = (time2) => {
          const [hours, mins] = time2.split(":").map(Number);
          return hours * 60 + mins;
        };
        const occupied = await db2.select().from(matches).where(eq8(matches.eventId, event.id));
        const hasOverlap = occupied.some((other) => JSON.parse(other.playerIds).includes(replacementPlayerId) && minutes4(other.startTime) < minutes4(match.startTime) + 60 && minutes4(match.startTime) < minutes4(other.startTime) + 60);
        if (hasOverlap) return Response.json({ error: "Spilleren har allerede en kamp p\xE5 dette tidspunkt." }, { status: 400 });
        await db2.update(matches).set({ playerIds: JSON.stringify(ids.map((id) => id === user.id ? replacementPlayerId : id)) }).where(eq8(matches.id, match.id));
        await db2.update(substitutions).set({ replacementPlayerId, status: "replaced", updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).where(eq8(substitutions.id, item.id));
        await db2.update(signups).set({ status: "active" }).where(eq8(signups.id, replacementSignup.id));
      } else {
        if (user.role !== "admin") return Response.json({ error: "Kun administratoren kan g\xF8re dette." }, { status: 403 });
        if (action === "set_registration") {
          if (!["auto", "open", "closed"].includes(body.mode)) return Response.json({ error: "V\xE6lg \xE5ben, lukket eller tidsplan." }, { status: 400 });
          await db2.update(events).set({ registrationOverride: body.mode }).where(eq8(events.id, event.id));
        } else if (action === "end_test") {
          if (!event.testActive) return Response.json({ error: "Der er ingen aktiv testrunde." }, { status: 400 });
          await db2.update(events).set({ testActive: false, registrationOverride: "closed" }).where(eq8(events.id, event.id));
        } else if (action === "generate") {
          return Response.json({ error: "Brug \u201CAlgoritme foresl\xE5 kampe\u201D under Kampplan Admin." }, { status: 400 });
        } else if (action === "publish") await db2.update(events).set({ status: "published", publishedAt: (/* @__PURE__ */ new Date()).toISOString(), planningInProgress: false }).where(eq8(events.id, event.id));
        else if (action === "set_level") await db2.update(players).set({ adminLevel: body.level || null }).where(eq8(players.id, Number(body.playerId)));
        else if (action === "update_match") {
          const { slots } = await loadPlaySchedule();
          if (!slots.some((s) => s.court === Number(body.court) && s.startTime === String(body.startTime))) return Response.json({ error: "Banen er ikke til r\xE5dighed p\xE5 dette tidspunkt." }, { status: 400 });
          await db2.update(matches).set({ court: Number(body.court), startTime: String(body.startTime), playerIds: JSON.stringify(body.playerIds.map(Number)), locked: Boolean(body.locked) }).where(and7(eq8(matches.id, Number(body.id)), eq8(matches.eventId, event.id)));
        } else if (action === "mark_absent") await db2.update(players).set({ suspendedEventId: event.id }).where(eq8(players.id, Number(body.playerId)));
      }
    }
    return NextResponse.json(await state());
  } catch (error) {
    if (error instanceof ArrangementContextError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof MfaError) return Response.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    const message = error instanceof Error ? error.message : "Noget gik galt";
    return Response.json({ error: message.includes("UNIQUE") ? "Medlemsnummeret er allerede oprettet. V\xE6lg \u201CLog ind\u201D og brug din personlige kode." : message }, { status: 500 });
  }
}
export {
  GET,
  POST,
  dynamic
};
