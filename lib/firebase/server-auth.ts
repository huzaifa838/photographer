import "server-only";
import { getFirebaseAdmin } from "@/lib/firebase/admin";

export async function verifyBearerToken(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;

  try {
    return await getFirebaseAdmin().auth.verifyIdToken(token, true);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      [
        "auth/argument-error",
        "auth/id-token-expired",
        "auth/id-token-revoked",
        "auth/invalid-id-token",
        "auth/user-disabled",
        "auth/user-not-found",
      ].includes(error.code)
    ) {
      return null;
    }
    throw error;
  }
}
