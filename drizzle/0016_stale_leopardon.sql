CREATE TABLE `proofNoteTemplates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`name` varchar(80) NOT NULL,
	`category` enum('approval','cover and layout','copy and typography','final review') NOT NULL,
	`applicableBookType` varchar(40) NOT NULL DEFAULT 'all',
	`content` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `proofNoteTemplates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `proofNoteTemplates` ADD CONSTRAINT `proofNoteTemplates_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;