CREATE TABLE `proofApprovals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`proofVersion` int NOT NULL DEFAULT 1,
	`approvedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `proofApprovals_id` PRIMARY KEY(`id`),
	CONSTRAINT `proofApprovals_bookId_unique` UNIQUE(`bookId`)
);
--> statement-breakpoint
CREATE TABLE `reviewAssignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`collaboratorId` int NOT NULL,
	`pageId` int,
	`checklistItem` enum('page review','comments','final design') NOT NULL,
	`note` varchar(500),
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviewAssignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `proofApprovals` ADD CONSTRAINT `proofApprovals_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proofApprovals` ADD CONSTRAINT `proofApprovals_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviewAssignments` ADD CONSTRAINT `reviewAssignments_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviewAssignments` ADD CONSTRAINT `reviewAssignments_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviewAssignments` ADD CONSTRAINT `reviewAssignments_collaboratorId_bookCollaborators_id_fk` FOREIGN KEY (`collaboratorId`) REFERENCES `bookCollaborators`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviewAssignments` ADD CONSTRAINT `reviewAssignments_pageId_bookPages_id_fk` FOREIGN KEY (`pageId`) REFERENCES `bookPages`(`id`) ON DELETE no action ON UPDATE no action;