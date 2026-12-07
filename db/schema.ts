import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const authRateLimits = sqliteTable('auth_rate_limits', {
  key: text('key').primaryKey(),
  attempts: integer('attempts').notNull(),
  expiresAt: integer('expires_at').notNull(),
  blockedUntil: integer('blocked_until').notNull(),
}, (t) => [index('idx_auth_rate_limits_expires').on(t.expiresAt)]);

export const optimizerDefaults = sqliteTable('optimizer_defaults', {
  id: integer('id').primaryKey(),
  weights: text('weights').notNull(),
});

export const registrationDefaults = sqliteTable('registration_defaults', {
  id: integer('id').primaryKey(),
  openDays: integer('open_days').notNull().default(2),
  openTime: text('open_time').notNull().default('06:00'),
  closeDays: integer('close_days').notNull().default(1),
  closeTime: text('close_time').notNull().default('12:00'),
});

export const players = sqliteTable("players", {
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
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [uniqueIndex("idx_players_member_no").on(t.memberNo),
  check("players_cr_range", sql`${t.christinRanking} IS NULL OR (typeof(${t.christinRanking}) = 'integer' AND ${t.christinRanking} BETWEEN 1 AND 9)`),
]);

export const sessions = sqliteTable("sessions", {
  mfaVersion: text('mfa_version'),
  tokenHash: text("token_hash").primaryKey(),
  playerId: integer("player_id").notNull(),
  expiresAt: text("expires_at").notNull(),
  lastSeenAt: text("last_seen_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index("idx_sessions_player_id").on(t.playerId)]);

export const pinResetTokens = sqliteTable("pin_reset_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  playerId: integer("player_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index("idx_pin_reset_tokens_player").on(t.playerId), index("idx_pin_reset_tokens_expires").on(t.expiresAt)]);

export const arrangements = sqliteTable('arrangements', {
  id: integer('id').primaryKey({autoIncrement:true}),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  format: text('format', {enum:['weekly', 'new_year']}).notNull(),
}, t => [uniqueIndex('idx_arrangements_slug').on(t.slug),
  check('arrangements_format', sql`${t.format} IN ('weekly', 'new_year')`),
]);

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Custom SQL triggers enforce membership (SQLite cannot add a populated FK
  // column with a non-null default without rebuilding the existing table).
  arrangementId: integer('arrangement_id').notNull().default(1),
  formatConfig: text('format_config').notNull().default(''),
  date: text("date").notNull(),
  registrationOpensAt: text("registration_opens_at").notNull(),
  registrationClosesAt: text("registration_closes_at").notNull(),
  registrationScheduleCustom: integer('registration_schedule_custom', {mode:'boolean'}).notNull().default(false),
  status: text("status", { enum: ["draft", "published", "cancelled"] }).notNull().default("draft"),
  publishedAt: text("published_at"),
  planningInProgress: integer('planning_in_progress', {mode:'boolean'}).notNull().default(false),
  registrationOverride: text("registration_override", { enum: ["auto", "open", "closed"] }).notNull().default("auto"),
  importedKampplan: text("imported_kampplan").notNull().default(""),
  isTest: integer("is_test", { mode: "boolean" }).notNull().default(false),
  testActive: integer("test_active", { mode: "boolean" }).notNull().default(false),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [uniqueIndex("idx_events_arrangement_date").on(t.arrangementId, t.date),
  check("events_registration_override", sql`${t.registrationOverride} IN ('auto', 'open', 'closed')`),
]);

export const signups = sqliteTable("signups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  playerId: integer("player_id").notNull(),
  availability: text("availability").notNull(),
  // NULL means simple participation; weekly preferences retain their numeric value.
  requestedHours: integer("requested_hours").default(1),
  signupOrder: integer("signup_order"),
  status: text("status", { enum: ["active", "waitlist", "cancelled"] }).notNull().default("active"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex("idx_signups_event_player").on(t.eventId, t.playerId),
  index("idx_signups_event_status").on(t.eventId, t.status),
  uniqueIndex("idx_signups_event_order").on(t.eventId, t.signupOrder),
]);

export const matchRequests = sqliteTable("match_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  creatorPlayerId: integer("creator_player_id").notNull(),
  invitedMemberNos: text("invited_member_nos").notNull(),
  acceptedPlayerIds: text("accepted_player_ids").notNull(),
  status: text("status", { enum: ["pending", "ready", "cancelled"] }).notNull().default("pending"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  completedAt: text("completed_at"),
}, (t) => [index("idx_match_requests_event_status").on(t.eventId, t.status)]);

export const matches = sqliteTable("matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  court: integer("court").notNull(),
  startTime: text("start_time").notNull(),
  playerIds: text("player_ids").notNull(),
  locked: integer("locked", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [index("idx_matches_event_time").on(t.eventId, t.startTime, t.court)]);

export const substitutions = sqliteTable("substitutions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  matchId: integer("match_id").notNull(),
  outgoingPlayerId: integer("outgoing_player_id").notNull(),
  replacementPlayerId: integer("replacement_player_id"),
  status: text("status", { enum: ["searching", "unresolved", "replaced"] }).notNull().default("searching"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  uniqueIndex("idx_substitutions_match_outgoing").on(t.matchId, t.outgoingPlayerId),
  index("idx_substitutions_event_status").on(t.eventId, t.status),
]);

export const optimizerJobs = sqliteTable('optimizer_jobs', {
  id: text('id').primaryKey(),
  eventId: integer('event_id').notNull(),
  status: text('status').notNull().default('queued'),
  snapshot: text('snapshot').notNull(),
  warning: text('warning').notNull().default(''),
  error: text('error').notNull().default(''),
  createdAt: text('created_at').notNull(),
  finishedAt: text('finished_at'),
}, t => [uniqueIndex('idx_optimizer_jobs_active').on(t.eventId).where(sql`${t.status} IN ('queued','running')`)]);

export const feedback = sqliteTable("feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  matchId: integer("match_id").notNull(),
  authorPlayerId: integer("author_player_id").notNull(),
  balance: text("balance", { enum: ["even", "uneven", "level_issue"] }).notNull(),
  subjectPlayerId: integer("subject_player_id"),
  direction: text("direction", { enum: ["stronger", "weaker"] }),
  comment: text("comment").notNull().default(""),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [uniqueIndex("idx_feedback_match_author").on(t.matchId, t.authorPlayerId)]);
