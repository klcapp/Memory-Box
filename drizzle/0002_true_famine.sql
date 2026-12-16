ALTER TABLE `books` ADD `coverDate` varchar(40);--> statement-breakpoint
ALTER TABLE `books` ADD `paperFinish` enum('matte','lustre') DEFAULT 'matte' NOT NULL;