import { bigint, int, longtext, mysqlEnum, mysqlTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/mysql-core";
import { ASSET_KINDS, BOOK_TYPES, ORDER_STATUSES } from "../server/bookTypes";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  /** Bumped by "sign out everywhere"; sessions signed with an older value stop working. */
  sessionVersion: int("sessionVersion").default(0).notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const books = mysqlTable("books", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull().references(() => users.id),
  bookType: mysqlEnum("bookType", BOOK_TYPES).notNull(),
  audience: mysqlEnum("audience", ["boy", "girl", "both"]).default("both").notNull(),
  title: varchar("title", { length: 90 }).notNull(),
  dedication: text("dedication"),
  coverStyle: mysqlEnum("coverStyle", ["canvas", "leather", "special"]),
  coverColor: mysqlEnum("coverColor", ["ivory", "navy", "forest", "burgundy", "charcoal"]),
  coverDate: varchar("coverDate", { length: 40 }),
  printSize: mysqlEnum("printSize", ["A3", "A4"]).default("A4").notNull(),
  paperFinish: mysqlEnum("paperFinish", ["matte", "lustre"]).default("matte").notNull(),
  coverLayout: mysqlEnum("coverLayout", ["classic", "photo window", "type-led"]).default("classic").notNull(),
  characterName: varchar("characterName", { length: 60 }),
  characterLook: mysqlEnum("characterLook", ["freckles", "curls", "braids", "glasses", "adventurer"]),
  /** Age of the main character, for the words of a ready-made book. */
  characterAge: int("characterAge"),
  /** The ready-made template the book was made from, if any (shared/bookTemplates.ts). */
  templateId: varchar("templateId", { length: 60 }),
  status: mysqlEnum("status", ORDER_STATUSES).default("draft").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const bookPages = mysqlTable("bookPages", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  pageNumber: int("pageNumber").notNull(),
  layout: mysqlEnum("layout", ["full image", "two-up", "story spread", "dedication", "collage", "comic", "freeform"]).notNull(),
  content: longtext("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const bookCollaborators = mysqlTable("bookCollaborators", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  email: varchar("email", { length: 320 }).notNull(),
  role: mysqlEnum("role", ["editor", "viewer"]).default("editor").notNull(),
  status: mysqlEnum("status", ["invited", "active", "removed"]).default("invited").notNull(),
  acceptedByUserId: int("acceptedByUserId").references(() => users.id),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  acceptedAt: timestamp("acceptedAt"),
  removedAt: timestamp("removedAt"),
});

export const collaborationPresence = mysqlTable("collaborationPresence", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  pageId: int("pageId").references(() => bookPages.id),
  userId: int("userId").notNull().references(() => users.id),
  displayName: varchar("displayName", { length: 140 }).notNull(),
  cursorX: int("cursorX"),
  cursorY: int("cursorY"),
  lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull().onUpdateNow(),
});

export const collaboratorPageComments = mysqlTable("collaboratorPageComments", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  pageId: int("pageId").notNull().references(() => bookPages.id),
  authorUserId: int("authorUserId").notNull().references(() => users.id),
  authorName: varchar("authorName", { length: 140 }).notNull(),
  comment: varchar("comment", { length: 500 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const printReadinessChecklists = mysqlTable("printReadinessChecklists", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().unique().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  pagesReviewedAt: timestamp("pagesReviewedAt"),
  commentsResolvedAt: timestamp("commentsResolvedAt"),
  finalCheckedAt: timestamp("finalCheckedAt"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const reviewAssignments = mysqlTable("reviewAssignments", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  collaboratorId: int("collaboratorId").notNull().references(() => bookCollaborators.id),
  pageId: int("pageId").references(() => bookPages.id),
  checklistItem: mysqlEnum("checklistItem", ["page review", "comments", "final design"]).notNull(),
  note: varchar("note", { length: 500 }),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const proofApprovals = mysqlTable("proofApprovals", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().unique().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  proofVersion: int("proofVersion").default(1).notNull(),
  approvedAt: timestamp("approvedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const proofVersionSnapshots = mysqlTable("proofVersionSnapshots", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  proofVersion: int("proofVersion").notNull(),
  pageSnapshots: longtext("pageSnapshots").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const proofVersionNotes = mysqlTable("proofVersionNotes", {
  id: int("id").autoincrement().primaryKey(),
  snapshotId: int("snapshotId").notNull().unique().references(() => proofVersionSnapshots.id),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  note: varchar("note", { length: 1000 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const proofNoteTemplates = mysqlTable("proofNoteTemplates", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull().references(() => users.id),
  name: varchar("name", { length: 80 }).notNull(),
  category: mysqlEnum("category", ["approval", "cover and layout", "copy and typography", "final review"]).notNull(),
  applicableBookType: varchar("applicableBookType", { length: 40 }).default("all").notNull(),
  content: varchar("content", { length: 1000 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const printVendorHandoffs = mysqlTable("printVendorHandoffs", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().unique().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  status: mysqlEnum("status", ["proof approved", "sent to vendor", "in production", "quality check", "shipped", "delivered"]).default("proof approved").notNull(),
  trackingReference: varchar("trackingReference", { length: 160 }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const pageRevisionHistory = mysqlTable("pageRevisionHistory", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  pageId: int("pageId").notNull().references(() => bookPages.id),
  actorUserId: int("actorUserId").notNull().references(() => users.id),
  actorName: varchar("actorName", { length: 140 }).notNull(),
  action: mysqlEnum("action", ["created", "updated", "reverted"]).notNull(),
  layout: mysqlEnum("layout", ["full image", "two-up", "story spread", "dedication", "collage", "comic", "freeform"]).notNull(),
  contentSnapshot: longtext("contentSnapshot").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const collaborationNotifications = mysqlTable("collaborationNotifications", {
  id: int("id").autoincrement().primaryKey(),
  recipientEmail: varchar("recipientEmail", { length: 320 }).notNull(),
  bookId: int("bookId").notNull().references(() => books.id),
  notificationType: mysqlEnum("notificationType", ["invitation", "access changed", "access removed", "invitation accepted", "print milestone"]).notNull(),
  message: varchar("message", { length: 500 }).notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const storyAlternatives = mysqlTable("storyAlternatives", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  theme: mysqlEnum("theme", ["bedtime", "adventure", "friendship", "family celebration", "new beginnings"]).notNull(),
  title: varchar("title", { length: 90 }).notNull(),
  story: longtext("story").notNull(),
  pageMoments: longtext("pageMoments").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const aiUsageEvents = mysqlTable("aiUsageEvents", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull().references(() => users.id),
  feature: mysqlEnum("feature", ["guidance", "proof template", "final polish"]).notNull(),
  model: varchar("model", { length: 60 }).notNull(),
  requestUnits: int("requestUnits").default(1).notNull(),
  promptTokens: int("promptTokens").default(0).notNull(),
  completionTokens: int("completionTokens").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const aiPreferences = mysqlTable("aiPreferences", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull().unique().references(() => users.id),
  highQualityFinalPolish: int("highQualityFinalPolish").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const reusablePageTemplates = mysqlTable("reusablePageTemplates", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull().references(() => users.id),
  name: varchar("name", { length: 80 }).notNull(),
  layout: mysqlEnum("layout", ["full image", "two-up", "story spread", "dedication", "collage", "comic", "freeform"]).notNull(),
  blocks: longtext("blocks").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const sharedPreviewLinks = mysqlTable("sharedPreviewLinks", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  tokenHash: varchar("tokenHash", { length: 128 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  revokedAt: timestamp("revokedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const reviewComments = mysqlTable("reviewComments", {
  id: int("id").autoincrement().primaryKey(),
  sharedPreviewLinkId: int("sharedPreviewLinkId").notNull().references(() => sharedPreviewLinks.id),
  pageNumber: int("pageNumber").notNull(),
  reviewerName: varchar("reviewerName", { length: 80 }),
  comment: varchar("comment", { length: 500 }).notNull(),
  ownerReply: varchar("ownerReply", { length: 500 }),
  ownerRepliedAt: timestamp("ownerRepliedAt"),
  resolvedAt: timestamp("resolvedAt"),
  ownerReadAt: timestamp("ownerReadAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const bookAssets = mysqlTable("bookAssets", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  storageKey: varchar("storageKey", { length: 512 }).notNull(),
  fileName: varchar("fileName", { length: 160 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  assetKind: mysqlEnum("assetKind", ASSET_KINDS).notNull(),
  /** Pixel size read from the image header at upload; null for older uploads. */
  width: int("width"),
  height: int("height"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  bookId: int("bookId").notNull().references(() => books.id),
  ownerId: int("ownerId").notNull().references(() => users.id),
  customerName: varchar("customerName", { length: 140 }).notNull(),
  customerEmail: varchar("customerEmail", { length: 320 }),
  status: mysqlEnum("status", ORDER_STATUSES).default("submitted").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").references(() => orders.id),
  notificationType: mysqlEnum("notificationType", ["new order", "order update"]).notNull(),
  message: varchar("message", { length: 500 }).notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * Shared rate-limit counters, so limits hold when the app runs on more than one
 * server. One row per limit key and fixed time window; old rows are swept.
 */
export const rateLimitHits = mysqlTable("rateLimitHits", {
  bucketKey: varchar("bucketKey", { length: 191 }).notNull(),
  windowStart: bigint("windowStart", { mode: "number" }).notNull(),
  hits: int("hits").default(0).notNull(),
}, table => [primaryKey({ columns: [table.bucketKey, table.windowStart] })]);
