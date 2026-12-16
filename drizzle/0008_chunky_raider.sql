CREATE TABLE `bookCollaborators` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`role` enum('editor','viewer') NOT NULL DEFAULT 'editor',
	`status` enum('invited','active','removed') NOT NULL DEFAULT 'invited',
	`acceptedByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`acceptedAt` timestamp,
	`removedAt` timestamp,
	CONSTRAINT `bookCollaborators_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `bookPages` MODIFY COLUMN `layout` enum('full image','two-up','story spread','dedication','collage','comic','freeform') NOT NULL;--> statement-breakpoint
ALTER TABLE `reusablePageTemplates` MODIFY COLUMN `layout` enum('full image','two-up','story spread','dedication','collage','comic','freeform') NOT NULL;--> statement-breakpoint
ALTER TABLE `bookCollaborators` ADD CONSTRAINT `bookCollaborators_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookCollaborators` ADD CONSTRAINT `bookCollaborators_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookCollaborators` ADD CONSTRAINT `bookCollaborators_acceptedByUserId_users_id_fk` FOREIGN KEY (`acceptedByUserId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;