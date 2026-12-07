"use client";

import Image from "next/image";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { createPhotoSlug, PHOTO_CATEGORIES, type UploadState } from "@/lib/photography";
import { cloudinarySignatureSchema, photoMetadataSchema, photoSlugSchema } from "@/lib/validation";
import { readApiJson } from "@/lib/api-client";

const fieldsSchema = z.object({
  title: z.string().trim().min(3, "Add a title with at least 3 characters.").max(120),
  description: z.string().trim().max(2000),
  altText: z.string().trim().min(5, "Describe what is visible in the photograph.").max(250),
  category: z.enum(PHOTO_CATEGORIES),
  tags: z.string(),
  location: z.string().trim().max(120),
});

type UploadFields = z.infer<typeof fieldsSchema>;
type CloudinaryUpload = {
  public_id: string;
  resource_type: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
};
type RetryableUpload = {
  file: File;
  publicId: string;
  slug: string;
};

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_DIMENSION = 10000;

function getFileError(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return "Choose a JPG, PNG, or WebP photograph. HEIC is not supported.";
  }
  if (file.size > MAX_FILE_BYTES) return "Photographs must be 20 MB or smaller.";
  if (!file.size) return "This file is empty.";
  return "";
}

async function getDimensions(file: File) {
  const bitmap = await createImageBitmap(file);
  const dimensions = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  if (
    dimensions.width < 320 ||
    dimensions.height < 240 ||
    dimensions.width > MAX_DIMENSION ||
    dimensions.height > MAX_DIMENSION
  ) {
    throw new Error("Image dimensions must be at least 320 × 240 and no more than 10,000 × 10,000 pixels.");
  }
  return dimensions;
}

function uploadToCloudinary(
  file: File,
  signed: z.infer<typeof cloudinarySignatureSchema>,
  onProgress: (progress: number) => void,
) {
  return new Promise<CloudinaryUpload>((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("api_key", signed.apiKey);
    body.append("signature", signed.signature);
    for (const [key, value] of Object.entries(signed.params)) {
      body.append(key, String(value));
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.timeout = 120_000;
    xhr.onerror = () => reject(new Error("The image upload could not reach Cloudinary."));
    xhr.onabort = () => reject(new Error("The image upload was cancelled."));
    xhr.ontimeout = () => reject(new Error("The image upload timed out. Please try again."));
    xhr.onload = () => {
      let payload: unknown;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("Cloudinary returned an unreadable response."));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        const cloudinaryMessage =
          typeof payload === "object" && payload !== null &&
          "error" in payload && typeof payload.error === "object" &&
          payload.error !== null && "message" in payload.error
            ? String(payload.error.message)
            : "Cloudinary rejected the photograph.";
        const errorMessage = /(?:timestamp.*(?:expired|too old|outside|range)|(?:expired|invalid).*signature|signature.*(?:expired|invalid))/i.test(cloudinaryMessage)
          ? "The Cloudinary upload signature expired or is invalid. Please try again to get a fresh signature."
          : cloudinaryMessage;
        reject(new Error(errorMessage));
        return;
      }
      const parsed = z.object({
        public_id: z.string(),
        resource_type: z.string(),
        width: z.number(),
        height: z.number(),
        format: z.string(),
        bytes: z.number(),
      }).safeParse(payload);
      if (!parsed.success || parsed.data.resource_type !== "image") {
        reject(new Error("Cloudinary returned invalid image metadata."));
        return;
      }
      resolve(parsed.data);
    };
    xhr.send(body);
  });
}

export function PhotoUploadForm() {
  const router = useRouter();
  const { user, configured } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [retryableUpload, setRetryableUpload] = useState<RetryableUpload | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [progress, setProgress] = useState(0);
  const [uploadState, setUploadState] = useState<UploadState | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const form = useForm<UploadFields>({
    resolver: zodResolver(fieldsSchema),
    defaultValues: {
      title: "",
      description: "",
      altText: "",
      category: PHOTO_CATEGORIES[0],
      tags: "",
      location: "",
    },
  });

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setMessage("");
    if (selected) {
      const error = getFileError(selected);
      if (error) {
        setUploadState("rejected");
        setFile(null);
        setMessage(error);
        setIsError(true);
        setPreviewUrl("");
        event.target.value = "";
        return;
      }
    }
    setFile(selected);
    setRetryableUpload(null);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : "");
  }

  async function submit(values: UploadFields) {
    setMessage("");
    setIsError(false);
    if (!user || !configured) {
      setMessage("Sign in to upload a photograph.");
      setIsError(true);
      return;
    }
    if (!user.emailVerified) {
      setMessage("Verify your email address before uploading.");
      setIsError(true);
      return;
    }
    if (!file) {
      setMessage("Choose a photograph to upload.");
      setIsError(true);
      return;
    }
    const retry = retryableUpload?.file === file ? retryableUpload : null;
    let uploadedPublicId = retry?.publicId ?? "";
    let slug = retry?.slug ?? "";
    const advanceStatus = (status: UploadState) => {
      setUploadState(status);
    };
    try {
      advanceStatus("initiated");
      const photoDetails = photoMetadataSchema.safeParse({
        ...values,
        tags: values.tags.split(",").map((tag) => tag.trim().replace(/^#/, "").toLowerCase()).filter(Boolean),
      });
      if (!photoDetails.success) {
        advanceStatus("rejected");
        setMessage(photoDetails.error.issues[0]?.message ?? "Check the photograph details.");
        setIsError(true);
        return;
      }
      const dimensions = await getDimensions(file);
      if (!retry) {
        const token = await user.getIdToken();
        const signatureResponse = await fetch("/api/cloudinary/signature", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const signatureBody = cloudinarySignatureSchema.parse(await readApiJson(signatureResponse));
        if (signatureBody.folder !== `photographs/${user.uid}`) {
          throw new Error("The upload signature is not scoped to your photograph folder.");
        }

        advanceStatus("uploading");
        setProgress(1);
        const uploaded = await uploadToCloudinary(
          file,
          signatureBody,
          (value) => setProgress(Math.min(value, 99)),
        );
        advanceStatus("uploaded");
        uploadedPublicId = uploaded.public_id;
        if (
          uploaded.public_id !== `${signatureBody.folder}/${uploaded.public_id.split("/").at(-1)}` ||
          uploaded.width !== dimensions.width ||
          uploaded.height !== dimensions.height ||
          uploaded.bytes > MAX_FILE_BYTES
        ) {
          throw new Error("The uploaded image did not match the selected file or allowed dimensions.");
        }

        const title = photoDetails.data.title;
        slug = photoSlugSchema.parse(createPhotoSlug(title, user.uid, crypto.randomUUID()));
        setRetryableUpload({ file, publicId: uploadedPublicId, slug });
      } else {
        advanceStatus("uploaded");
      }

      advanceStatus("processing");
      setMessage("Checking the uploaded image and saving its details…");
      setProgress(99);
      const saveToken = await user.getIdToken();
      const createResponse = await fetch("/api/photos", {
        method: "POST",
        headers: { Authorization: `Bearer ${saveToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...photoDetails.data,
          publicId: uploadedPublicId,
          slug,
        }),
      });
      const saved = await readApiJson(createResponse);
      const savedPhotoSchema = z.object({
        id: z.string(),
        status: z.enum(["pending", "published", "rejected"]),
        visibility: z.enum(["private", "public"]),
      });
      const parsedSavedPhoto = savedPhotoSchema.safeParse(saved.photo);
      if (saved.ok !== true || !parsedSavedPhoto.success || parsedSavedPhoto.data.id !== slug) {
        throw new Error("The server did not confirm that the photograph was saved.");
      }
      const { status, visibility } = parsedSavedPhoto.data;
      if (
        (status === "pending" && visibility !== "private") ||
        (status === "published" && visibility !== "public") ||
        (status === "rejected" && visibility !== "private")
      ) {
        throw new Error("The saved photograph has an invalid publication state.");
      }
      setRetryableUpload(null);
      advanceStatus(status);
      setMessage(status === "published"
        ? "Your photograph is published publicly."
        : status === "rejected"
          ? "Your photograph was reviewed. Check its status in your studio."
          : "Your photograph is submitted for review and will appear publicly after approval.");
      setProgress(100);
      router.push("/dashboard");
      router.refresh();
    } catch (error) {
      advanceStatus("failed");
      if (uploadedPublicId && user && !retry) {
        try {
          const token = await user.getIdToken();
          const cleanupResponse = await fetch("/api/cloudinary/cleanup", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ publicId: uploadedPublicId }),
          });
          await readApiJson(cleanupResponse);
          setRetryableUpload(null);
        } catch (cleanupError) {
          const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : "The uploaded asset could not be removed.";
          setMessage(`${error instanceof Error ? error.message : "Upload failed."} Also, ${cleanupMessage}`);
          setIsError(true);
          setProgress(0);
          return;
        }
      }
      setMessage(error instanceof Error ? error.message : "Upload failed. Please try again.");
      setIsError(true);
      setProgress(0);
    }
  }

  return (
    <form className="upload-layout" onSubmit={form.handleSubmit(submit)}>
      <div>
        <label className="upload-drop">
          {previewUrl ? (
            <span className="upload-preview">
              <Image alt="Selected photograph preview" fill sizes="(max-width: 720px) 100vw, 60vw" src={previewUrl} unoptimized />
              <span className="upload-preview-label">{file?.name}</span>
            </span>
          ) : (
            <>
              <span className="upload-drop-icon"><ImagePlus size={23} /></span>
              <strong>Choose your photograph</strong>
              <span>JPG, PNG, or WebP · up to 20 MB · at least 320 × 240 px</span>
              <span className="button button-outline button-small"><UploadCloud size={14} /> Browse files</span>
            </>
          )}
          <input accept="image/jpeg,image/png,image/webp" aria-label="Select photograph file" onChange={chooseFile} type="file" />
        </label>
        {file && !previewUrl && <p className="field-hint">{file.name}</p>}
        {progress > 0 && progress < 100 && (
          <div aria-label={`${uploadState === "processing" ? "Saving photograph metadata" : "Upload progress"}: ${progress}%`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={progress} className="progress-track" role="progressbar">
            <div className="progress-bar" style={{ width: `${progress}%` }} />
          </div>
        )}
        {message && <p className={isError ? "form-error" : "form-success"} role={isError ? "alert" : "status"}>{message}</p>}
      </div>
      <div>
        <div className="field">
          <label htmlFor="photoTitle">Title</label>
          <input id="photoTitle" maxLength={120} {...form.register("title")} />
          {form.formState.errors.title && <span className="field-error">{form.formState.errors.title.message}</span>}
        </div>
        <div className="field">
          <label htmlFor="photoDescription">Description</label>
          <textarea id="photoDescription" maxLength={2000} {...form.register("description")} />
          {form.formState.errors.description && <span className="field-error">{form.formState.errors.description.message}</span>}
        </div>
        <div className="field">
          <label htmlFor="photoAlt">Image description (alt text)</label>
          <input id="photoAlt" maxLength={250} {...form.register("altText")} />
          {form.formState.errors.altText && <span className="field-error">{form.formState.errors.altText.message}</span>}
        </div>
        <div className="field">
          <label htmlFor="photoCategory">Category</label>
          <select id="photoCategory" {...form.register("category")}>
            {PHOTO_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="photoTags">Tags</label>
          <input id="photoTags" placeholder="coast, evening light, film" {...form.register("tags")} />
          <span className="field-hint">Separate up to 12 tags with commas.</span>
        </div>
        <div className="field">
          <label htmlFor="photoLocation">Location (optional)</label>
          <input id="photoLocation" maxLength={120} {...form.register("location")} />
        </div>
        <div className="visibility-option">
          <span><strong><UploadCloud size={12} /> Published publicly</strong><small>Your photograph appears in Explore and on your public profile after upload.</small></span>
        </div>
        <button className="button form-submit" disabled={form.formState.isSubmitting || progress > 0 && progress < 100} type="submit">
          {form.formState.isSubmitting ? "Uploading…" : "Upload photograph"}
        </button>
      </div>
    </form>
  );
}
