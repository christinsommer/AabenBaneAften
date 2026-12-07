CREATE TABLE `arrangements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`format` text NOT NULL,
	CONSTRAINT "arrangements_format" CHECK("arrangements"."format" IN ('weekly', 'new_year'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_arrangements_slug` ON `arrangements` (`slug`);--> statement-breakpoint
INSERT INTO `arrangements` (`id`,`slug`,`name`,`format`) VALUES
  (1,'aaben-bane-aften','Åben Bane Aften','weekly'),
  (2,'nytaarsturnering','Nytårsturnering','new_year');
--> statement-breakpoint
DROP INDEX `idx_events_date`;--> statement-breakpoint
ALTER TABLE `events` ADD `arrangement_id` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_events_arrangement_date` ON `events` (`arrangement_id`,`date`);
--> statement-breakpoint
-- Preserve events and its dependent custom triggers by using an additive column.
-- Enforce both relationship integrity and single-day capacity atomically.
CREATE TRIGGER events_arrangement_insert BEFORE INSERT ON events
BEGIN
  SELECT RAISE(ABORT,'Unknown arrangement')
    WHERE NOT EXISTS (SELECT 1 FROM arrangements WHERE id=NEW.arrangement_id);
  SELECT RAISE(ABORT,'Arrangement has only one play day')
    WHERE EXISTS (SELECT 1 FROM arrangements WHERE id=NEW.arrangement_id AND format='new_year')
      AND EXISTS (SELECT 1 FROM events WHERE arrangement_id=NEW.arrangement_id);
END;
--> statement-breakpoint
CREATE TRIGGER events_arrangement_immutable BEFORE UPDATE OF arrangement_id ON events
WHEN NEW.arrangement_id <> OLD.arrangement_id
BEGIN
  SELECT RAISE(ABORT,'Play days cannot change arrangement');
END;
--> statement-breakpoint
CREATE TRIGGER arrangements_preserve_format BEFORE UPDATE OF format ON arrangements
WHEN NEW.format <> OLD.format AND EXISTS (SELECT 1 FROM events WHERE arrangement_id=OLD.id)
BEGIN
  SELECT RAISE(ABORT,'Cannot change format of an arrangement with play days');
END;
--> statement-breakpoint
CREATE TRIGGER arrangements_preserve_identity BEFORE UPDATE OF id ON arrangements
WHEN NEW.id <> OLD.id AND EXISTS (SELECT 1 FROM events WHERE arrangement_id=OLD.id)
BEGIN
  SELECT RAISE(ABORT,'Cannot change identity of an arrangement with play days');
END;
--> statement-breakpoint
CREATE TRIGGER arrangements_preserve_referenced BEFORE DELETE ON arrangements
WHEN EXISTS (SELECT 1 FROM events WHERE arrangement_id=OLD.id)
BEGIN
  SELECT RAISE(ABORT,'Cannot delete an arrangement with play days');
END;
