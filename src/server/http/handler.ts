import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { ForbiddenError, UnauthorisedError } from "@/lib/rbac/permissions";
import { isProd } from "@/lib/env";
import { logger } from "@/lib/logger";

/** A failure the user is allowed to read. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code = "BAD_REQUEST",
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "that") => new AppError(`We couldn't find ${what}.`, 404, "NOT_FOUND");
export const conflict = (msg: string) => new AppError(msg, 409, "CONFLICT");

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, { status: 200, ...init });
}

export function created<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function fail(message: string, status: number, code: string, details?: unknown) {
  return NextResponse.json({ error: { message, code, details } }, { status });
}

/**
 * Wraps a route handler so no unhandled throw ever reaches the client as a
 * stack trace. Known errors keep their message; unknown ones are logged with
 * a reference the user can quote to support.
 */
export function route<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (error) {
      return toResponse(error);
    }
  };
}

export function toResponse(error: unknown): Response {
  if (error instanceof ZodError) {
    const details = error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return fail("Check the highlighted fields.", 422, "VALIDATION_FAILED", details);
  }
  if (error instanceof UnauthorisedError) return fail(error.message, 401, "UNAUTHORISED");
  if (error instanceof ForbiddenError) return fail(error.message, 403, "FORBIDDEN");
  if (error instanceof AppError) return fail(error.message, error.status, error.code, error.details);

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return fail("That already exists.", 409, "DUPLICATE");
    if (error.code === "P2025") return fail("We couldn't find that.", 404, "NOT_FOUND");
    if (error.code === "P2003") return fail("That reference doesn't exist.", 422, "FK_VIOLATION");
  }

  const ref = crypto.randomUUID().slice(0, 8);
  logger.error("unhandled_route_error", { ref, error: String(error), stack: (error as Error)?.stack });
  return fail(
    isProd ? `Something went wrong. Reference ${ref}.` : `${String(error)} (ref ${ref})`,
    500,
    "INTERNAL",
  );
}
