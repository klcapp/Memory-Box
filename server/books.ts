import { and, desc, eq } from "drizzle-orm";
import { bookAssets, bookCollaborators, bookPages, books, notifications, orders, storyAlternatives } from "../drizzle/schema";
import { getDb } from "./db";

export async function getBooksForOwner(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(books).where(eq(books.ownerId, ownerId)).orderBy(desc(books.updatedAt));
}

export async function getBookForOwner(bookId: number, ownerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(books).where(and(eq(books.id, bookId), eq(books.ownerId, ownerId))).limit(1);
  return rows[0];
}

export type BookAccessRole = "owner" | "editor" | "viewer";

export function resolveBookAccessRole(input: { ownerId: number; userId: number; collaborator?: { role: "editor" | "viewer"; status: "invited" | "active" | "removed"; acceptedByUserId: number | null } }) {
  if (input.ownerId === input.userId) return "owner" as const;
  if (input.collaborator?.status === "active" && input.collaborator.acceptedByUserId === input.userId) return input.collaborator.role;
  return undefined;
}

export async function getBookAccess(bookId: number, user: { id: number; email: string | null }) {
  const db = await getDb();
  if (!db) return undefined;
  const bookRows = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
  const book = bookRows[0];
  if (!book) return undefined;
  if (book.ownerId === user.id) return { book, role: "owner" as const };
  if (!user.email) return undefined;
  const collaborators = await db.select().from(bookCollaborators).where(and(eq(bookCollaborators.bookId, bookId), eq(bookCollaborators.email, user.email.trim().toLowerCase()), eq(bookCollaborators.status, "active"), eq(bookCollaborators.acceptedByUserId, user.id))).limit(1);
  const collaborator = collaborators[0];
  const role = collaborator ? resolveBookAccessRole({ ownerId: book.ownerId, userId: user.id, collaborator }) : undefined;
  return role ? { book, role } : undefined;
}

export function canEditBook(role: BookAccessRole) {
  return role === "owner" || role === "editor";
}

export async function getBookPageCount(bookId: number) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.select({ id: bookPages.id }).from(bookPages).where(eq(bookPages.bookId, bookId));
  return rows.length;
}

export async function getBookPages(bookId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(bookPages).where(eq(bookPages.bookId, bookId)).orderBy(bookPages.pageNumber);
}

export async function getPrivateAssetSummaries(bookId: number, ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ id: bookAssets.id, fileName: bookAssets.fileName, assetKind: bookAssets.assetKind, width: bookAssets.width, height: bookAssets.height, createdAt: bookAssets.createdAt })
    .from(bookAssets)
    .where(and(eq(bookAssets.bookId, bookId), eq(bookAssets.ownerId, ownerId)));
}

export async function getStoryAlternativesForOwner(bookId: number, ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(storyAlternatives).where(and(eq(storyAlternatives.bookId, bookId), eq(storyAlternatives.ownerId, ownerId))).orderBy(desc(storyAlternatives.createdAt));
}

export async function getAdminOrders() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: orders.id,
      status: orders.status,
      createdAt: orders.createdAt,
      customerName: orders.customerName,
      customerEmail: orders.customerEmail,
      bookType: books.bookType,
      bookTitle: books.title,
    })
    .from(orders)
    .innerJoin(books, eq(orders.bookId, books.id))
    .orderBy(desc(orders.createdAt));
}

export async function getAdminNotifications() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(8);
}
