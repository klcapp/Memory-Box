CREATE TABLE `printReadinessChecklists` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`pagesReviewedAt` timestamp,
	`commentsResolvedAt` timestamp,
	`finalCheckedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `printReadinessChecklists_id` PRIMARY KEY(`id`),
	CONSTRAINT `printReadinessChecklists_bookId_unique` UNIQUE(`bookId`)
);
--> statement-breakpoint
ALTER TABLE `printReadinessChecklists` ADD CONSTRAINT `printReadinessChecklists_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `printReadinessChecklists` ADD CONSTRAINT `printReadinessChecklists_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;