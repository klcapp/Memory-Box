CREATE TABLE `aiPreferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`highQualityFinalPolish` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `aiPreferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `aiPreferences_ownerId_unique` UNIQUE(`ownerId`)
);
--> statement-breakpoint
CREATE TABLE `aiUsageEvents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`feature` enum('guidance','proof template','final polish') NOT NULL,
	`model` varchar(60) NOT NULL,
	`requestUnits` int NOT NULL DEFAULT 1,
	`promptTokens` int NOT NULL DEFAULT 0,
	`completionTokens` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `aiUsageEvents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `aiPreferences` ADD CONSTRAINT `aiPreferences_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aiUsageEvents` ADD CONSTRAINT `aiUsageEvents_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;