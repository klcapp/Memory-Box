CREATE TABLE `collaboratorPageComments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`pageId` int NOT NULL,
	`authorUserId` int NOT NULL,
	`authorName` varchar(140) NOT NULL,
	`comment` varchar(500) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `collaboratorPageComments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `collaboratorPageComments` ADD CONSTRAINT `collaboratorPageComments_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collaboratorPageComments` ADD CONSTRAINT `collaboratorPageComments_pageId_bookPages_id_fk` FOREIGN KEY (`pageId`) REFERENCES `bookPages`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collaboratorPageComments` ADD CONSTRAINT `collaboratorPageComments_authorUserId_users_id_fk` FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;