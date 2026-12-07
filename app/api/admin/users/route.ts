import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { hasAdminClaim } from "@/lib/security/admin";
import { withApiError } from "@/lib/api-response";

const querySchema = z.object({ pageToken: z.string().max(4096).optional() });

export const GET = withApiError("admin/users:GET", async (request: Request) => {
  await connection();
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  if (!hasAdminClaim(identity)) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    pageToken: params.get("pageToken") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user page token." }, { status: 400 });
  }

  const { auth } = getFirebaseAdmin();
  const result = await auth.listUsers(50, parsed.data.pageToken);
  return NextResponse.json({
    users: result.users.map((user) => ({
      uid: user.uid,
      email: user.email ?? "",
      displayName: user.displayName ?? "",
      emailVerified: user.emailVerified,
      disabled: user.disabled,
      createdAt: user.metadata.creationTime ?? "",
      lastSignInAt: user.metadata.lastSignInTime ?? "",
      admin: user.customClaims?.admin === true,
    })),
    nextPageToken: result.pageToken ?? null,
  }, { headers: { "Cache-Control": "private, no-store" } });
});
