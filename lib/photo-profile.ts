import "server-only";
import { z } from "zod";
import { usernameSchema } from "@/lib/validation";

const displayNameSchema = z.string().trim().min(2).max(60);

export const PHOTO_PROFILE_REQUIRED_FIELDS = ["username", "displayName"] as const;
export type PhotoProfileField = (typeof PHOTO_PROFILE_REQUIRED_FIELDS)[number];

export function getMissingPhotoProfileFields(
  profile: Record<string, unknown> | undefined,
): PhotoProfileField[] {
  const missingFields: PhotoProfileField[] = [];
  if (!usernameSchema.safeParse(profile?.username).success) {
    missingFields.push("username");
  }
  if (!displayNameSchema.safeParse(profile?.displayName).success) {
    missingFields.push("displayName");
  }
  return missingFields;
}

export function getPhotoProfileCompletionError(
  missingFields: readonly PhotoProfileField[],
) {
  const fieldNames = missingFields.join(", ");
  return {
    error: `Complete your profile before uploading photographs. Missing required fields: ${fieldNames}.`,
    missingFields,
  };
}
