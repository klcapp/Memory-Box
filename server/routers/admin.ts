import { z } from "zod";
import { notifications, orders } from "../../drizzle/schema";
import { ORDER_STATUSES } from "../bookTypes";
import { getAdminNotifications, getAdminOrders } from "../books";
import { getDb } from "../db";
import { adminProcedure, router } from "../_core/trpc";
import { eq } from "drizzle-orm";

export const adminRouter = router({
  orders: adminProcedure.query(() => getAdminOrders()),
  notifications: adminProcedure.query(() => getAdminNotifications()),
  updateOrderStatus: adminProcedure.input(z.object({ orderId: z.number().int().positive(), status: z.enum(ORDER_STATUSES) })).mutation(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new Error("Database connection is unavailable.");
    await db.update(orders).set({ status: input.status }).where(eq(orders.id, input.orderId));
    return { success: true };
  }),
  markNotificationRead: adminProcedure.input(z.object({ notificationId: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new Error("Database connection is unavailable.");
    await db.update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, input.notificationId));
    return { success: true };
  }),
});
