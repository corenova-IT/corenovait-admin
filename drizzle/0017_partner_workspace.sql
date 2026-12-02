ALTER TABLE `marketing_activities` ADD `stream_id` int;--> statement-breakpoint
ALTER TABLE `marketing_activities` ADD CONSTRAINT `marketing_activities_stream_id_streams_id_fk` FOREIGN KEY (`stream_id`) REFERENCES `streams`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `mkt_stream_idx` ON `marketing_activities` (`stream_id`);
--> statement-breakpoint
-- A Partner's own workspace: they can download their own figures as a CSV file. Which rows are in it is still decided
-- by lib/dal/scope.ts (their streams and countries only); this only turns the action on, for the role and for
-- the people who already hold it.
UPDATE `preset_permissions` SET `can_export` = 1 WHERE `preset_id` = 'stream_partner' AND `module` = 'stream_partner';
--> statement-breakpoint
UPDATE `user_permissions` SET `can_export` = 1 WHERE `module` = 'stream_partner' AND `user_id` IN (SELECT `id` FROM `users` WHERE `preset_id` = 'stream_partner');
--> statement-breakpoint
UPDATE `role_presets` SET `description` = 'Runs one or more revenue streams in assigned countries as their own workspace: calendar, projects, income, costs, team and marketing, only for the data that matches both. Cannot change revenue shares. Two-factor required.' WHERE `id` = 'stream_partner';
