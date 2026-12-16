CREATE TABLE `printVendorHandoffs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`status` enum('proof approved','sent to vendor','in production','quality check','shipped','delivered') NOT NULL DEFAULT 'proof approved',
	`trackingReference` varchar(160),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `printVendorHandoffs_id` PRIMARY KEY(`id`),
	CONSTRAINT `printVendorHandoffs_bookId_unique` UNIQUE(`bookId`)
);
--> statement-breakpoint
CREATE TABLE `proofVersionSnapshots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookId` int NOT NULL,
	`ownerId` int NOT NULL,
	`proofVersion` int NOT NULL,
	`pageSnapshots` longtext NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `proofVersionSnapshots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `printVendorHandoffs` ADD CONSTRAINT `printVendorHandoffs_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `printVendorHandoffs` ADD CONSTRAINT `printVendorHandoffs_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proofVersionSnapshots` ADD CONSTRAINT `proofVersionSnapshots_bookId_books_id_fk` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `proofVersionSnapshots` ADD CONSTRAINT `proofVersionSnapshots_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;