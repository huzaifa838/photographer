import "server-only";
import { v2 as cloudinary } from "cloudinary";

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !apiKey || !apiSecret || !uploadPreset) return null;

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  return { cloudName, apiKey, apiSecret, uploadPreset };
}

export function isCloudinaryConfigured() {
  return getCloudinaryConfig() !== null;
}

export async function getAuthenticatedCloudinaryAsset(publicId: string) {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new Error("Cloudinary is not configured.");
  }
  return cloudinary.api.resource(publicId, {
    resource_type: "image",
    type: "authenticated",
  });
}

export function createCloudinaryUploadSignature(
  uid: string,
  publicId: string,
  purpose: "photo" | "avatar" = "photo",
) {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, and CLOUDINARY_UPLOAD_PRESET.",
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `${purpose === "photo" ? "photographs" : "avatars"}/${uid}`;
  const params = {
    allowed_formats: ["jpg", "jpeg", "png", "webp"],
    folder,
    overwrite: false,
    public_id: publicId,
    timestamp,
    type: "authenticated",
    upload_preset: config.uploadPreset,
  };
  const signature = cloudinary.utils.api_sign_request(params, config.apiSecret);
  return {
    apiKey: config.apiKey,
    cloudName: config.cloudName,
    folder,
    params,
    signature,
  };
}

export function createCloudinaryDeliveryUrl(publicId: string, width: number) {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new Error("Cloudinary is not configured.");
  }
  return cloudinary.url(publicId, {
    type: "authenticated",
    secure: true,
    sign_url: true,
    transformation: [
      { width, crop: "limit", quality: "auto", fetch_format: "auto" },
    ],
  });
}

export async function deleteCloudinaryAsset(publicId: string) {
  const config = getCloudinaryConfig();
  if (!config) throw new Error("Cloudinary is not configured.");
  const result = await cloudinary.uploader.destroy(publicId, {
    type: "authenticated",
    invalidate: true,
    resource_type: "image",
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary deletion failed: ${result.result}`);
  }
}
