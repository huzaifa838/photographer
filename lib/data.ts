import "server-only";


import { FieldPath, FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  createCloudinaryDeliveryUrl,
  isCloudinaryConfigured,
} from "@/lib/cloudinary";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { FIRESTORE_INDEX_MESSAGE, isMissingFirestoreIndexError } from "@/lib/firestore-errors";
import {
  getSearchTerms,
  type Photo,
  type PhotographerProfile,
  type PublicPhoto,
} from "@/lib/photography";

export type PhotoDocument = Omit<
  Photo,
  "id" | "createdAt" | "updatedAt" | "imageUrl" | "status"
> & {
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  status?: Photo["status"];
};

export function photoFromDocument(
  id: string,
  data: PhotoDocument,
  imageWidth = 1200,
): PublicPhoto {
  return {
    id,
    title: data.title,
    description: data.description,
    altText: data.altText,
    category: data.category,
    tags: data.tags,
    location: data.location,
    visibility: "public",
    status: "published",
    username: data.username,
    displayName: data.displayName,
    profilePhotoUrl: data.profilePhotoPublicId
      ? createCloudinaryDeliveryUrl(data.profilePhotoPublicId, 120)
      : data.profilePhotoUrl ?? "",
    width: data.width,
    height: data.height,
    createdAt: data.createdAt?.toDate().toISOString() ?? "",
    updatedAt: data.updatedAt?.toDate().toISOString() ?? "",
    imageUrl: createCloudinaryDeliveryUrl(data.publicId, imageWidth),
  };
}

function profileFromDocument(
  uid: string,
  data: FirebaseFirestore.DocumentData,
): PhotographerProfile {
  return {
    uid,
    username: data.username,
    displayName: data.displayName,
    profilePhotoUrl: data.profilePhotoPublicId
      ? createCloudinaryDeliveryUrl(data.profilePhotoPublicId, 240)
      : data.profilePhotoUrl ?? "",
    bio: data.bio ?? "",
    location: data.location ?? "",
    createdAt: data.createdAt?.toDate?.().toISOString?.() ?? "",
  };
}

export async function getPublicPhotos(options?: {
  category?: string;
  pageSize?: number;
  search?: string;
}) {
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return { configured: false as const, photos: [], error: undefined };
  }
  const { db } = getFirebaseAdmin();
  const pageSize = Math.min(Math.max(options?.pageSize ?? 24, 1), 48);
  const queryName = [
    "public-gallery",
    options?.category ? "category" : "",
    options?.search ? "search" : "",
  ].filter(Boolean).join(":");
  let query: FirebaseFirestore.Query = db
    .collection("photos")
    .where("status", "==", "published")
    .where("visibility", "==", "public");

  if (options?.category) query = query.where("category", "==", options.category);
  if (options?.search) {
    const tokens = getSearchTerms(options.search);
    if (!tokens.length) {
      return { configured: true as const, photos: [], nextCursor: null, error: undefined };
    }
    query = query.where("searchTokens", "array-contains-any", tokens);
  }
  let result: FirebaseFirestore.QuerySnapshot;
  try {
    result = await query
      .orderBy("createdAt", "desc")
      .orderBy(FieldPath.documentId(), "desc")
      .limit(pageSize + 1)
      .get();
  } catch (error) {
    console.error(`[firestore:${queryName}]`, error);
    if (!isMissingFirestoreIndexError(error)) throw error;
    return {
      configured: true as const,
      photos: [],
      nextCursor: null,
      error: FIRESTORE_INDEX_MESSAGE,
    };
  }
  const documents = result.docs.slice(0, pageSize);
  const last = documents.at(-1);
  return {
    configured: true as const,
    photos: documents.map((document) =>
      photoFromDocument(document.id, document.data() as PhotoDocument),
    ),
    nextCursor:
      result.docs.length > pageSize && last
        ? Buffer.from(JSON.stringify({
            createdAt: last.get("createdAt").toDate().toISOString(),
            id: last.id,
          })).toString("base64url")
        : null,
    error: undefined,
  };
}

export async function getPublicPhoto(slug: string) {
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return { configured: false as const, photo: null };
  }
  const { db } = getFirebaseAdmin();
  const document = await db.collection("photos").doc(slug).get();
  if (
    !document.exists ||
    document.data()?.status !== "published" ||
    document.data()?.visibility !== "public"
  ) {
    return { configured: true as const, photo: null };
  }
  return {
    configured: true as const,
    photo: photoFromDocument(document.id, document.data() as PhotoDocument, 1800),
  };
}

export async function getPublicPhotographer(username: string) {
  if (!isFirebaseAdminConfigured() || !isCloudinaryConfigured()) {
    return { configured: false as const, profile: null, photos: [], error: undefined };
  }
  const { db } = getFirebaseAdmin();
  const handle = username.toLowerCase();
  const usernameDocument = await db.collection("usernames").doc(handle).get();
  if (!usernameDocument.exists) {
    return { configured: true as const, profile: null, photos: [], error: undefined };
  }

  const uid = usernameDocument.get("uid") as string;
  const userDocument = await db.collection("users").doc(uid).get();
  const userData = userDocument.data();
  if (!userDocument.exists || !userData) {
    return { configured: true as const, profile: null, photos: [], error: undefined };
  }
  let photos: FirebaseFirestore.QuerySnapshot;
  try {
    photos = await db
      .collection("photos")
      .where("userId", "==", uid)
      .where("status", "==", "published")
      .where("visibility", "==", "public")
      .orderBy("createdAt", "desc")
      .orderBy(FieldPath.documentId(), "desc")
      .limit(48)
      .get();
  } catch (error) {
    console.error("[firestore:photographer-profile-gallery]", error);
    if (!isMissingFirestoreIndexError(error)) throw error;
    return {
      configured: true as const,
      profile: profileFromDocument(uid, userData),
      photos: [],
      error: FIRESTORE_INDEX_MESSAGE,
    };
  }
  return {
    configured: true as const,
    profile: profileFromDocument(uid, userData),
    photos: photos.docs.map((document) =>
      photoFromDocument(document.id, document.data() as PhotoDocument),
    ),
    error: undefined,
  };
}

export async function verifyPhotoOwner(
  photoId: string,
  uid: string,
) {
  const { db } = getFirebaseAdmin();
  const reference = db.collection("photos").doc(photoId);
  const snapshot = await reference.get();
  if (!snapshot.exists || snapshot.get("userId") !== uid) return null;
  return { reference, data: snapshot.data()! };
}

export function serverTimestamp() {
  return FieldValue.serverTimestamp();
}
