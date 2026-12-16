CREATE TABLE `storyAlternatives` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`theme` enum('bedtime','adventure','friendship','family celebration','new beginnings') NOT NULL,
	`title` varchar(90) NOT NULL,
	`story` longtext NOT NULL,
	`pageMoments` longtext NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `storyAlternatives_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `storyAlternatives` ADD CONSTRAINT `storyAlternatives_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `storyAlternatives` ADD CONSTRAINT `storyAlternatives_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;