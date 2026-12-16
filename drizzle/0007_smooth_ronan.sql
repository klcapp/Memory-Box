ALTER TABLE `reviewComments` ADD `ownerReply` varchar(500);--> statement-breakpoint
ALTER TABLE `reviewComments` ADD `ownerRepliedAt` timestamp;--> statement-breakpoint
ALTER TABLE `reviewComments` ADD `resolvedAt` timestamp;--> statement-breakpoint
ALTER TABLE `reviewComments` ADD `ownerReadAt` timestamp;