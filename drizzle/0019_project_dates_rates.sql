CREATE TABLE `exchange_rates` (
	`currency` char(3) NOT NULL,
	`rate_to_base` decimal(18,8) NOT NULL,
	`updated_by` varchar(36),
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `exchange_rates_currency` PRIMARY KEY(`currency`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `received_on` date;--> statement-breakpoint
ALTER TABLE `projects` ADD `due_on` date;--> statement-breakpoint
ALTER TABLE `projects` ADD `fee_platform_minor` bigint;--> statement-breakpoint
ALTER TABLE `projects` ADD `fee_withdrawal_minor` bigint;--> statement-breakpoint
ALTER TABLE `projects` ADD `fee_vat_minor` bigint;--> statement-breakpoint
ALTER TABLE `projects` ADD `fee_other_minor` bigint;