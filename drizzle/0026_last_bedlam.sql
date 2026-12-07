-- No table references signups by foreign key. Rebuild only this table to allow
-- NULL requested_hours for simple registration; restore every custom trigger.
CREATE TABLE `__signup_sequence` (`value` integer NOT NULL);
--> statement-breakpoint
INSERT INTO `__signup_sequence` SELECT seq FROM sqlite_sequence WHERE name='signups';
--> statement-breakpoint
CREATE TABLE `__new_signups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`event_id` integer NOT NULL,
	`player_id` integer NOT NULL,
	`availability` text NOT NULL,
	`requested_hours` integer DEFAULT 1,
	`signup_order` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_signups`("id", "event_id", "player_id", "availability", "requested_hours", "signup_order", "status", "created_at") SELECT "id", "event_id", "player_id", "availability", "requested_hours", "signup_order", "status", "created_at" FROM `signups`;--> statement-breakpoint
DROP TABLE `signups`;--> statement-breakpoint
ALTER TABLE `__new_signups` RENAME TO `signups`;--> statement-breakpoint
UPDATE sqlite_sequence SET seq=MAX(seq,COALESCE((SELECT value FROM __signup_sequence),0)) WHERE name='signups';
--> statement-breakpoint
DROP TABLE `__signup_sequence`;
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_signups_event_player` ON `signups` (`event_id`,`player_id`);--> statement-breakpoint
CREATE INDEX `idx_signups_event_status` ON `signups` (`event_id`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_signups_event_order` ON `signups` (`event_id`,`signup_order`);--> statement-breakpoint
ALTER TABLE `events` ADD `format_config` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TRIGGER signups_assign_order AFTER INSERT ON signups
WHEN NEW.signup_order IS NULL AND (NEW.requested_hours > 0 OR NEW.requested_hours IS NULL) AND NEW.status <> 'cancelled'
BEGIN
  UPDATE signups SET signup_order=(SELECT COALESCE(MAX(signup_order),0)+1 FROM signups WHERE event_id=NEW.event_id) WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER signups_rejoin_order AFTER UPDATE OF requested_hours,status ON signups
WHEN (NEW.requested_hours > 0 OR NEW.requested_hours IS NULL) AND NEW.status <> 'cancelled'
  AND (OLD.requested_hours=0 OR OLD.status='cancelled' OR OLD.signup_order IS NULL)
BEGIN
  UPDATE signups SET signup_order=(SELECT COALESCE(MAX(signup_order),0)+1 FROM signups WHERE event_id=NEW.event_id) WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER privacy_no_closed_signup BEFORE INSERT ON signups
WHEN EXISTS (SELECT 1 FROM profile_privacy WHERE player_id=NEW.player_id AND closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'Closed profile'); END;
--> statement-breakpoint
CREATE TRIGGER signups_format_insert BEFORE INSERT ON signups
BEGIN
  SELECT RAISE(ABORT,'Invalid simple registration') WHERE EXISTS
    (SELECT 1 FROM events e JOIN arrangements a ON a.id=e.arrangement_id WHERE e.id=NEW.event_id AND a.format='new_year')
    AND (NEW.requested_hours IS NOT NULL OR NEW.availability<>'[]');
  SELECT RAISE(ABORT,'Weekly registration requires hours') WHERE NEW.requested_hours IS NULL AND NOT EXISTS
    (SELECT 1 FROM events e JOIN arrangements a ON a.id=e.arrangement_id WHERE e.id=NEW.event_id AND a.format='new_year');
END;
--> statement-breakpoint
CREATE TRIGGER signups_format_update BEFORE UPDATE OF requested_hours,availability,event_id ON signups
BEGIN
  SELECT RAISE(ABORT,'Invalid simple registration') WHERE EXISTS
    (SELECT 1 FROM events e JOIN arrangements a ON a.id=e.arrangement_id WHERE e.id=NEW.event_id AND a.format='new_year')
    AND (NEW.requested_hours IS NOT NULL OR NEW.availability<>'[]');
  SELECT RAISE(ABORT,'Weekly registration requires hours') WHERE NEW.requested_hours IS NULL AND NOT EXISTS
    (SELECT 1 FROM events e JOIN arrangements a ON a.id=e.arrangement_id WHERE e.id=NEW.event_id AND a.format='new_year');
END;
