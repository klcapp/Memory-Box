CREATE TABLE `rateLimitHits` (
	`bucketKey` varchar(191) NOT NULL,
	`windowStart` bigint NOT NULL,
	`hits` int NOT NULL DEFAULT 0,
	CONSTRAINT `rateLimitHits_bucketKey_windowStart_pk` PRIMARY KEY(`bucketKey`,`windowStart`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `sessionVersion` int DEFAULT 0 NOT NULL;