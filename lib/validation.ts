import { z } from "zod";
import { PHOTO_CATEGORIES } from "@/lib/photography";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(24, "Usernames can be up to 24 characters.")
  .regex(/^[a-z0-9_]+$/, "Use only letters, numbers, and underscores.");

export const profileSchema = z.object({
  username: usernameSchema,
  displayName: z.string().trim().min(2).max(60),
  bio: z.string().trim().max(280).default(""),
  location: z.string().trim().max(100).default(""),
  profilePhotoPublicId: z.string().max(200).or(z.literal("")).default(""),
});

export const photoMetadataSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000),
  altText: z.string().trim().min(5).max(250),
  category: z.enum(PHOTO_CATEGORIES),
  tags: z.array(z.string().trim().min(1).max(24)).max(12),
  location: z.string().trim().max(120),
});

export const photoSchema = photoMetadataSchema.extend({
  visibility: z.enum(["public", "private"]),
});

export const photoSlugSchema = z.string().regex(/^[a-z0-9-]{1,100}$/);

export const photoResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  altText: z.string(),
  category: z.enum(PHOTO_CATEGORIES),
  tags: z.array(z.string()),
  location: z.string(),
  visibility: z.enum(["public", "private"]),
  status: z.enum(["pending", "published", "rejected"]),
  rejectionReason: z.string().optional(),
  userId: z.string(),
  username: z.string(),
  displayName: z.string(),
  profilePhotoUrl: z.string(),
  profilePhotoPublicId: z.string().optional(),
  publicId: z.string(),
  imageUrl: z.string(),
  width: z.number(),
  height: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
}).passthrough();

export const publicPhotoResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  altText: z.string(),
  category: z.enum(PHOTO_CATEGORIES),
  tags: z.array(z.string()),
  location: z.string(),
  visibility: z.literal("public"),
  status: z.literal("published"),
  username: z.string(),
  displayName: z.string(),
  profilePhotoUrl: z.string(),
  imageUrl: z.string(),
  width: z.number(),
  height: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const publicPhotoPageSchema = z.object({
  photos: z.array(publicPhotoResponseSchema),
  nextCursor: z.string().nullable(),
});

export const dashboardResponseSchema = z.object({
  profile: z.object({
    username: z.string(),
    displayName: z.string(),
    bio: z.string(),
    location: z.string(),
    profilePhotoUrl: z.string(),
  }).passthrough().nullable(),
  photos: z.array(photoResponseSchema),
  nextCursor: z.string().nullable(),
  stats: z.object({
    total: z.number(),
    pending: z.number(),
    published: z.number(),
    rejected: z.number(),
  }),
});

export const photoDetailResponseSchema = z.object({
  photo: photoResponseSchema,
});

export const cloudinarySignatureSchema = z.object({
  apiKey: z.string(),
  cloudName: z.string(),
  folder: z.string(),
  params: z.object({
    allowed_formats: z.array(z.enum(["jpg", "jpeg", "png", "webp"])),
    folder: z.string(),
    overwrite: z.boolean(),
    public_id: z.string(),
    timestamp: z.number().int().positive(),
    type: z.literal("authenticated"),
    upload_preset: z.string(),
  }).strict(),
  signature: z.string(),
}).refine((signature) => signature.params.folder === signature.folder, {
  message: "Cloudinary signature folder does not match its signed parameters.",
});

export const registrationSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  username: usernameSchema,
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const reportSchema = z.object({
  photoId: z.string().min(1).max(100),
  reason: z.enum(["copyright", "nudity", "harassment", "spam", "other"]),
  details: z.string().trim().max(1000),
});

export const moderationDecisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }).strict(),
  z.object({
    action: z.literal("reject"),
    reason: z.string().trim().max(1000).optional(),
  }).strict(),
]);

export const adminPhotoStatusSchema = z.enum(["pending", "published", "rejected", "all"]);

export const adminPhotoPageSchema = z.object({
  photos: z.array(photoResponseSchema.extend({
    photographerEmail: z.string(),
  })),
  nextCursor: z.string().nullable(),
});

export const adminOverviewSchema = z.object({
  registeredUsers: z.number(),
  totalPhotos: z.number(),
  pendingPhotos: z.number(),
  publishedPhotos: z.number(),
  rejectedPhotos: z.number(),
});

export const adminUsersPageSchema = z.object({
  users: z.array(z.object({
    uid: z.string(),
    email: z.string(),
    displayName: z.string(),
    emailVerified: z.boolean(),
    disabled: z.boolean(),
    createdAt: z.string(),
    lastSignInAt: z.string(),
    admin: z.boolean(),
  })),
  nextPageToken: z.string().nullable(),
});
