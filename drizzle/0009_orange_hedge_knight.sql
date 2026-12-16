CREATE TABLE `collaborationNotifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`recipientEmail` varchar(320) NOT NULL,
	`bookId` int NOT NULL,
	`notificationType` enum('invitation','access changed','access removed','invitation accepted') NOT NULL,
	`message` varchar(500) NOT NULL,
	`readAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `collaborationNotifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `collaborationPresence` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`pageId` int,
	`userId` int NOT NULL,
	`displayName` varchar(140) NOT NULL,
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `collaborationPresence_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pageRevisionHistory` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`pageId` int NOT NULL,
	`actorUserId` int NOT NULL,
	`actorName` varchar(140) NOT NULL,
	`action` enum('created','updated','reverted') NOT NULL,
	`layout` enum('full image','two-up','story spread','dedication','collage','comic','freeform') NOT NULL,
	`contentSnapshot` longtext NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `pageRevisionHistory_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `collaborationNotifications` ADD CONSTRAINT `collaborationNotifications_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collaborationPresence` ADD CONSTRAINT `collaborationPresence_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collaborationPresence` ADD CONSTRAINT `collaborationPresence_pageId_bookPages_id_fk` FOREIGN KEY (`pageId`) REFERENCES `bookPages`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collaborationPresence` ADD CONSTRAINT `collaborationPresence_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pageRevisionHistory` ADD CONSTRAINT `pageRevisionHistory_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pageRevisionHistory` ADD CONSTRAINT `pageRevisionHistory_pageId_bookPages_id_fk` FOREIGN KEY (`pageId`) REFERENCES `bookPages`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pageRevisionHistory` ADD CONSTRAINT `pageRevisionHistory_actorUserId_users_id_fk` FOREIGN KEY (`actorUserId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;