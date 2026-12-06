-- Several partners can now run the same stream. Each row records which partner it belongs to (partner_id),
-- and a partner sees only their own rows. Additive except the two keys that made a stream and a project name
-- unique: both are replaced by wider ones in the same file. Nothing is deleted.
--
-- Order matters: a new index is added before the old key is dropped, because the foreign keys on
-- stream_partner_streams.stream_id and projects.stream_id need an index at every moment.
ALTER TABLE `employee_pay_plans` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `employee_pay_records` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `expenses` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `income_entries` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `projects` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `projects` ADD `partner_key` varchar(36) GENERATED ALWAYS AS (coalesce(`partner_id`, '')) STORED;--> statement-breakpoint
ALTER TABLE `subscriptions` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `tasks` ADD `partner_id` varchar(36);--> statement-breakpoint
-- Give every existing row to the partner who holds its stream today (until now a stream had exactly one partner).
-- Money rows also need the row's country to be one of that partner's, which is exactly what the partner could see
-- before; anything else stays with no partner (admin only), as it was.
UPDATE `projects` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
UPDATE `tasks` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
UPDATE `income_entries` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` JOIN `stream_partner_countries` c ON c.`user_id` = s.`user_id` AND c.`country_code` = t.`country_code` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
UPDATE `expenses` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` JOIN `stream_partner_countries` c ON c.`user_id` = s.`user_id` AND c.`country_code` = t.`country_code` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
UPDATE `subscriptions` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` JOIN `stream_partner_countries` c ON c.`user_id` = s.`user_id` AND c.`country_code` = t.`country_code` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
UPDATE `employee_pay_plans` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` JOIN `stream_partner_countries` c ON c.`user_id` = s.`user_id` AND c.`country_code` = t.`country_code` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
UPDATE `employee_pay_records` t JOIN `stream_partner_streams` s ON s.`stream_id` = t.`stream_id` JOIN `stream_partner_countries` c ON c.`user_id` = s.`user_id` AND c.`country_code` = t.`country_code` SET t.`partner_id` = s.`user_id`;--> statement-breakpoint
CREATE INDEX `sps_stream_idx` ON `stream_partner_streams` (`stream_id`);--> statement-breakpoint
ALTER TABLE `stream_partner_streams` DROP PRIMARY KEY;--> statement-breakpoint
ALTER TABLE `stream_partner_streams` ADD PRIMARY KEY(`stream_id`,`user_id`);--> statement-breakpoint
ALTER TABLE `projects` ADD CONSTRAINT `projects_stream_partner_name_uq` UNIQUE(`stream_id`,`name`,`partner_key`);--> statement-breakpoint
ALTER TABLE `projects` DROP INDEX `projects_stream_name_uq`;--> statement-breakpoint
ALTER TABLE `employee_pay_plans` ADD CONSTRAINT `employee_pay_plans_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `employee_pay_records` ADD CONSTRAINT `employee_pay_records_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `income_entries` ADD CONSTRAINT `income_entries_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `projects` ADD CONSTRAINT `projects_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_partner_id_users_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `pay_plan_partner_idx` ON `employee_pay_plans` (`partner_id`);--> statement-breakpoint
CREATE INDEX `pay_record_partner_idx` ON `employee_pay_records` (`partner_id`);--> statement-breakpoint
CREATE INDEX `expense_partner_idx` ON `expenses` (`partner_id`);--> statement-breakpoint
CREATE INDEX `income_partner_idx` ON `income_entries` (`partner_id`);--> statement-breakpoint
CREATE INDEX `projects_partner_idx` ON `projects` (`partner_id`);--> statement-breakpoint
CREATE INDEX `sub_partner_idx` ON `subscriptions` (`partner_id`);--> statement-breakpoint
CREATE INDEX `task_partner_idx` ON `tasks` (`partner_id`);
