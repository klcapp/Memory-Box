import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { createRateLimiter } from "./rateLimit";

export const GENERIC_SERVER_ERROR = "Something went wrong on our side. Please try again in a moment.";

/**
 * Unexpected server errors (database, storage, AI provider) can carry internal
 * details in their message. Clients only ever see a fixed message for them;
 * the detail is logged on the server.
 */
export function formatServerError<S extends { message: string; data: Record<string, unknown> }>(shape: S, error: TRPCError, isDevelopment: boolean): S {
  if (error.code !== "INTERNAL_SERVER_ERROR") return shape;
  // tRPC wraps errors it didn't create itself (database, storage, fetch…) and
  // copies their message; those are the ones that can carry internal detail.
  const wrapped = error.cause instanceof Error && error.cause.message === error.message;
  if (!wrapped) return shape;
  console.error("[tRPC] Internal error:", error.cause);
  if (isDevelopment) return shape;
  const { stack: _stack, ...data } = shape.data;
  return { ...shape, message: GENERIC_SERVER_ERROR, data };
}

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return formatServerError(shape, error, process.env.NODE_ENV === "development");
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);

/**
 * Per-caller rate limit for expensive or public procedures. Signed-in callers
 * are keyed by account, everyone else by IP address (Express `trust proxy` is
 * set, so this is the client address behind Railway's proxy).
 */
export function rateLimit(name: string, limit: number, windowMs: number) {
  const limiter = createRateLimiter({ limit, windowMs });
  return t.middleware(async ({ ctx, next }) => {
    const caller = ctx.user ? `user:${ctx.user.id}` : `ip:${ctx.req?.ip ?? "unknown"}`;
    if (!limiter.hit(`${name}:${caller}`)) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "That's a lot of requests at once. Please wait a minute and try again." });
    }
    return next();
  });
}
