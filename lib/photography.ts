export const PHOTO_CATEGORIES = [
  "Architecture",
  "Black & White",
  "Documentary",
  "Landscape",
  "Macro",
  "Nature",
  "People",
  "Street",
  "Travel",
  "Wildlife",
] as const;

export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number];
export type PhotoVisibility = "public" | "private";
export type PhotoStatus = "pending" | "published" | "rejected";
export type UploadState =
  | "initiated"
  | "uploading"
  | "uploaded"
  | "processing"
  | "pending"
  | "published"
  | "failed"
  | "rejected";

export interface Photo {
  id: string;
  title: string;
  description: string;
  altText: string;
  category: PhotoCategory;
  tags: string[];
  location: string;
  visibility: PhotoVisibility;
  status: PhotoStatus;
  rejectionReason?: string;
  userId: string;
  username: string;
  displayName: string;
  profilePhotoUrl: string;
  profilePhotoPublicId?: string;
  publicId: string;
  imageUrl: string;
  width: number;
  height: number;
  createdAt: string;
  updatedAt: string;
}

export type PublicPhoto = Omit<
  Photo,
  "visibility" | "status" | "rejectionReason" | "userId" | "profilePhotoPublicId" | "publicId"
> & {
  visibility: "public";
  status: "published";
};

export interface PhotographerProfile {
  uid: string;
  username: string;
  displayName: string;
  profilePhotoUrl: string;
  bio: string;
  location: string;
  createdAt: string;
}

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export function createPhotoSlug(title: string, userId: string, randomId: string) {
  const userSegment = slugify(userId).replace(/-/g, "").slice(0, 6) || "user";
  const randomSegment = slugify(randomId).replace(/-/g, "").slice(0, 8) || "upload";
  const uniqueSuffix = `${userSegment}-${randomSegment}`;
  const maxTitleLength = 100 - uniqueSuffix.length - 1;
  const titleSegment =
    slugify(title).slice(0, maxTitleLength).replace(/-+$/g, "") || "photograph";

  return `${titleSegment}-${uniqueSuffix}`;
}

export function getSearchTerms(value: string) {
  return createSearchTokens([value]).slice(0, 10);
}

export function createSearchTokens(values: readonly (string | undefined)[]) {
  return [...new Set(
    values
      .filter((value): value is string => typeof value === "string")
      .flatMap((value) =>
        value
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((token) => token.length > 1),
      ),
  )].slice(0, 100);
}
