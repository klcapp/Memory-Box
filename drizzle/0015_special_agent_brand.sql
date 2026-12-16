CREATE TABLE `proofVersionNotes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`snapshotId` int NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`note` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `proofVersionNotes_id` PRIMARY KEY(`id`),
	CONSTRAINT `proofVersionNotes_snapshotId_unique` UNIQUE(`snapshotId`)
);
--> statement-breakpoint
ALTER TABLE `collaborationNotifications` MODIFY COLUMN `notificationType` enum('invitation','access changed','access removed','invitation accepted','print milestone') NOT NULL;--> statement-breakpoint
ALTER TABLE `proofVersionNotes` ADD CONSTRAINT `proofVersionNotes_snapshotId_proofVersionSnapshots_id_fk` FOREIGN KEY (`snapshotId`) REFERENCES `proofVersionSnapshots`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proofVersionNotes` ADD CONSTRAINT `proofVersionNotes_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proofVersionNotes` ADD CONSTRAINT `proofVersionNotes_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;