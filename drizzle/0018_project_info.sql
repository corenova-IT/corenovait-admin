CREATE TABLE `saved_options` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`kind` varchar(30) NOT NULL,
	`value` varchar(200) NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `saved_options_id` PRIMARY KEY(`id`),
	CONSTRAINT `saved_options_uq` UNIQUE(`user_id`,`kind`,`value`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `client_name` varchar(200);--> statement-breakpoint
ALTER TABLE `projects` ADD `website_url` varchar(300);--> statement-breakpoint
ALTER TABLE `projects` ADD `work_notes` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `status` varchar(20) DEFAULT 'ongoing' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `price_minor` bigint;--> statement-breakpoint
ALTER TABLE `projects` ADD `price_currency` char(3);--> statement-breakpoint
ALTER TABLE `projects` ADD `price_fx_rate_to_base` decimal(18,8);--> statement-breakpoint
ALTER TABLE `projects` ADD `stream_label` varchar(120);--> statement-breakpoint
ALTER TABLE `projects` ADD `kind_label` varchar(120);--> statement-breakpoint
ALTER TABLE `projects` ADD `lead_name` varchar(120);--> statement-breakpoint
ALTER TABLE `saved_options` ADD CONSTRAINT `saved_options_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `saved_options_user_idx` ON `saved_options` (`user_id`,`kind`);--> statement-breakpoint
CREATE INDEX `projects_status_idx` ON `projects` (`status`);