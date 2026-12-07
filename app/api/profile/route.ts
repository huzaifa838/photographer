import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedCloudinaryAsset, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { profileSchema, usernameSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { withApiError } from "@/lib/api-response";

const profileBootstrapSchema = z.object({
  username: usernameSchema.optional(),
  displayName: z.string().trim().min(2).max(60).optional(),
}).strict();
const displayNameSchema = z.string().trim().min(2).max(60);

function getGeneratedUsernameBase(name: string, email: string) {
  const source = email.split("@")[0] || name;
  const normalized = source
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return normalized.length >= 3 ? normalized : "photographer";
}

function getGoogleProfilePhotoUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /^lh\d+\.googleusercontent\.com$/i.test(url.hostname)
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

export const POST = withApiError("profile:POST", async (request: Request) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to create your profile." }, { status: 401 });
  }

  let input: unknown = {};
  if (request.body) {
    try {
      input = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
  }
  const parsed = profileBootstrapSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: z.flattenError(parsed.error).fieldErrors }, { status: 400 });
  }

  const email = identity.email ?? "";
  if (!email) {
    return NextResponse.json({ error: "Your sign-in provider did not return an email address." }, { status: 400 });
  }
  const providerName = typeof identity.name === "string" ? identity.name.trim() : "";
  const fallbackName = email.split("@")[0] ?? "";
  const displayNameCandidate = parsed.data.displayName ?? (providerName.length >= 2 ? providerName : fallbackName);
  const displayName = (displayNameCandidate.length >= 2 ? displayNameCandidate : "Photographer").slice(0, 60);
  const profilePhotoUrl = getGoogleProfilePhotoUrl(identity.picture);
  const { db } = getFirebaseAdmin();
  const profileRef = db.collection("users").doc(identity.uid);
  let username = "";

  try {
    await db.runTransaction(async (transaction) => {
      const profileSnapshot = await transaction.get(profileRef);
      const profileData = profileSnapshot.data();
      const existingUsername = usernameSchema.safeParse(profileData?.username);
      const existingDisplayName = displayNameSchema.safeParse(profileData?.displayName);
      let usernameBase = existingUsername.success
        ? existingUsername.data
        : parsed.data.username ?? getGeneratedUsernameBase(displayName, email);
      let useExactUsername = Boolean(existingUsername.success || parsed.data.username);

      if (existingUsername.success) {
        const existingUsernameRef = db.collection("usernames").doc(existingUsername.data);
        const existingReservation = await transaction.get(existingUsernameRef);
        if (
          !existingReservation.exists ||
          existingReservation.get("uid") === identity.uid
        ) {
          username = existingUsername.data;
          transaction.set(existingUsernameRef, { uid: identity.uid });
        } else {
          usernameBase = getGeneratedUsernameBase(displayName, email);
          useExactUsername = false;
        }
      }

      const maxSuffix = useExactUsername ? 1 : 1000;
      for (let suffix = 0; !username && suffix < maxSuffix; suffix += 1) {
        const suffixText = suffix === 0 ? "" : `_${suffix}`;
        const candidate = `${usernameBase.slice(0, 24 - suffixText.length)}${suffixText}`;
        const usernameRef = db.collection("usernames").doc(candidate);
        const reservation = await transaction.get(usernameRef);
        if (reservation.exists && reservation.get("uid") !== identity.uid) {
          if (useExactUsername) throw new UsernameTakenError();
          continue;
        }

        username = candidate;
        transaction.set(usernameRef, { uid: identity.uid });
      }

      if (!username) throw new UsernameSpaceExhaustedError();

      const dataToSave = {
        uid: identity.uid,
        username,
        displayName: existingDisplayName.success ? existingDisplayName.data : displayName,
        email,
        bio: typeof profileData?.bio === "string" ? profileData.bio : "",
        location: typeof profileData?.location === "string" ? profileData.location : "",
        profilePhotoPublicId:
          typeof profileData?.profilePhotoPublicId === "string"
            ? profileData.profilePhotoPublicId
            : "",
        profilePhotoUrl:
          typeof profileData?.profilePhotoUrl === "string" && profileData.profilePhotoUrl
            ? profileData.profilePhotoUrl
            : profilePhotoUrl,
        createdAt: profileData?.createdAt ?? FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (profileSnapshot.exists) {
        transaction.set(profileRef, dataToSave, { merge: true });
      } else {
        transaction.create(profileRef, dataToSave);
      }
    });
  } catch (error) {
    if (error instanceof UsernameSpaceExhaustedError) {
      return NextResponse.json({ error: "A unique username could not be reserved. Please contact support." }, { status: 409 });
    }
    if (error instanceof UsernameTakenError) {
      return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true, username });
});

export const PUT = withApiError("profile:PUT", async (request: Request) => {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin is not configured." }, { status: 503 });
  }
  const identity = await verifyBearerToken(request);
  if (!identity) {
    return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401 });
  }

  const rate = await checkRateLimit(identity.uid, "profile");
  if (!rate.configured) {
    return NextResponse.json({ error: "Profile updates are temporarily unavailable because rate limiting is not configured." }, { status: 503 });
  }
  if (!rate.success) {
    return NextResponse.json({ error: "Too many profile updates. Try again shortly." }, { status: 429 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: z.flattenError(parsed.error).fieldErrors }, { status: 400 });
  }

  if (parsed.data.profilePhotoPublicId) {
    if (!isCloudinaryConfigured()) {
      return NextResponse.json({ error: "Cloudinary is not configured for profile photographs." }, { status: 503 });
    }
    if (!parsed.data.profilePhotoPublicId.startsWith(`avatars/${identity.uid}/`)) {
      return NextResponse.json({ error: "The profile photograph must be uploaded to your account’s avatar folder." }, { status: 400 });
    }
    try {
      const asset = await getAuthenticatedCloudinaryAsset(parsed.data.profilePhotoPublicId);
      if (
        asset.public_id !== parsed.data.profilePhotoPublicId ||
        asset.type !== "authenticated" ||
        asset.resource_type !== "image" ||
        !["jpg", "jpeg", "png", "webp"].includes(asset.format) ||
        asset.bytes > 4 * 1024 * 1024
      ) {
        return NextResponse.json({ error: "The profile photograph must be a supported image no larger than 4 MB." }, { status: 400 });
      }
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "http_code" in error &&
        error.http_code === 404
      ) {
        return NextResponse.json({ error: "The uploaded profile photograph was not found." }, { status: 400 });
      }
      throw error;
    }
  }

  const { db } = getFirebaseAdmin();
  const profileRef = db.collection("users").doc(identity.uid);
  const usernameRef = db.collection("usernames").doc(parsed.data.username);

  try {
    await db.runTransaction(async (transaction) => {
      const [profileSnapshot, usernameSnapshot] = await Promise.all([
        transaction.get(profileRef),
        transaction.get(usernameRef),
      ]);
      if (usernameSnapshot.exists && usernameSnapshot.get("uid") !== identity.uid) {
        throw new UsernameTakenError();
      }

      const previousUsername = usernameSchema.safeParse(profileSnapshot.get("username"));
      if (
        previousUsername.success &&
        previousUsername.data !== parsed.data.username
      ) {
        throw new UsernameImmutableError();
      }
      transaction.set(usernameRef, { uid: identity.uid });
      transaction.set(profileRef, {
        uid: identity.uid,
        username: parsed.data.username,
        displayName: parsed.data.displayName,
        bio: parsed.data.bio,
        location: parsed.data.location,
        profilePhotoPublicId: parsed.data.profilePhotoPublicId,
        email: identity.email ?? "",
        ...(!profileSnapshot.exists
          ? {
              profilePhotoUrl: "",
              createdAt: FieldValue.serverTimestamp(),
            }
          : {}),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

    });
  } catch (error) {
    if (error instanceof UsernameTakenError) {
      return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
    }
    if (error instanceof UsernameImmutableError) {
      return NextResponse.json({ error: "Usernames cannot be changed after account creation." }, { status: 409 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true, username: parsed.data.username });
});

class UsernameTakenError extends Error {}
class UsernameImmutableError extends Error {}
class UsernameSpaceExhaustedError extends Error {}
