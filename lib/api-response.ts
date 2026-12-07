import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import {
  FIRESTORE_INDEX_MESSAGE,
  isMissingFirestoreIndexError,
} from "@/lib/firestore-errors";
import { RateLimitUnavailableError } from "@/lib/rate-limit";

type RouteHandler<Arguments extends unknown[]> = (
  ...arguments_: Arguments
) => Promise<Response>;

function sanitizeMessage(message: string, limit: number) {
  return message
    .replace(
      /https:\/\/console\.firebase\.google\.com\/[^\s)]+/gi,
      "[Firebase index link omitted]",
    )
    .replace(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/gi, "[credential redacted]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]")
    .replace(
      /\b(api[_-]?secret|private[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token)(\s*[:=]\s*)["']?[^\s,;"']+/gi,
      "$1$2[redacted]",
    )
    .replace(
      /([?&](?:api_key|api_secret|signature|token|key)=)[^&\s]+/gi,
      "$1[redacted]",
    )
    .slice(0, limit);
}

function getDiagnostic(error: unknown) {
  if (!(error instanceof Error)) {
    return {
      name: "UnknownError",
      code: undefined,
      message: "An untyped server error occurred.",
      cause: undefined,
    };
  }

  const code =
    "code" in error && (typeof error.code === "string" || typeof error.code === "number")
      ? error.code
      : undefined;
  const message = sanitizeMessage(error.message, 500);
  const cause =
    error.cause instanceof Error
      ? {
          name: error.cause.name,
          code:
            "code" in error.cause &&
            (typeof error.cause.code === "string" || typeof error.cause.code === "number")
              ? error.cause.code
              : undefined,
          message: sanitizeMessage(error.cause.message, 300),
        }
      : undefined;

  return { name: error.name, code, message, cause };
}

export function withApiError<Arguments extends unknown[]>(
  scope: string,
  handler: RouteHandler<Arguments>,
): RouteHandler<Arguments> {
  return async (...arguments_) => {
    try {
      return await handler(...arguments_);
    } catch (error) {
      unstable_rethrow(error);
      const diagnostic = getDiagnostic(error);
      console.error(`[api:${scope}]`, diagnostic);
      const rateLimitFailure = error instanceof RateLimitUnavailableError;
      const missingFirestoreIndex = isMissingFirestoreIndexError(error);
      const message = rateLimitFailure
        ? "Rate limiting is temporarily unavailable. Please try again shortly."
        : missingFirestoreIndex
          ? FIRESTORE_INDEX_MESSAGE
          : "The request could not be completed. Please try again.";
      const status = rateLimitFailure || missingFirestoreIndex ? 503 : 500;
      return NextResponse.json(
        { error: message },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}
