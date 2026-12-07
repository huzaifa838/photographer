import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

let profileLimiter: Ratelimit | undefined;
let uploadLimiter: Ratelimit | undefined;

export class RateLimitUnavailableError extends Error {
  constructor(cause: unknown) {
    super("The rate limiting service could not be reached.", { cause });
    this.name = "RateLimitUnavailableError";
  }
}

function createLimiter(prefix: string, requests: number, window: `${number} m`) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(requests, window),
    prefix,
    analytics: true,
  });
}

export async function checkRateLimit(
  key: string,
  kind: "profile" | "upload",
) {
  const limiter =
    kind === "profile"
      ? (profileLimiter ??= createLimiter("photographer:profile", 5, "10 m") ?? undefined)
      : (uploadLimiter ??= createLimiter("photographer:upload", 20, "10 m") ?? undefined);

  if (!limiter) return { configured: false as const };
  try {
    const result = await limiter.limit(key);
    return { configured: true as const, success: result.success, reset: result.reset };
  } catch (error) {
    throw new RateLimitUnavailableError(error);
  }
}
