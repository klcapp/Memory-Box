CREATE TABLE `reviewComments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sharedPreviewLinkId` int NOT NULL,
	`pageNumber` int NOT NULL,
	`reviewerName` varchar(80),
	`comment` varchar(500) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviewComments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `reviewComments` ADD CONSTRAINT `reviewComments_sharedPreviewLinkId_sharedPreviewLinks_id_fk` FOREIGN KEY (`sharedPreviewLinkId`) REFERENCES `sharedPreviewLinks`(`id`) ON DELETE no action ON UPDATE no action;