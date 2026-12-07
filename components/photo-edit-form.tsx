"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthGate } from "@/components/auth-gate";
import { useAuth } from "@/components/auth-provider";
import { PHOTO_CATEGORIES, type PhotoStatus } from "@/lib/photography";
import { photoMetadataSchema } from "@/lib/validation";
import { readApiJson } from "@/lib/api-client";
import { photoDetailResponseSchema } from "@/lib/validation";

const editFieldsSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000),
  altText: z.string().trim().min(5).max(250),
  category: z.enum(PHOTO_CATEGORIES),
  tags: z.string(),
  location: z.string().trim().max(120),
});
type EditFields = z.infer<typeof editFieldsSchema>;
type PhotoData = Omit<EditFields, "tags"> & {
  id: string;
  publicId: string;
  imageUrl: string;
  visibility: "public" | "private";
  status: PhotoStatus;
  rejectionReason?: string;
  tags: string[];
};

function PhotoEditor() {
  const params = useParams<{ slug: string }>();
  const photoId = params.slug;
  const router = useRouter();
  const { user } = useAuth();
  const [photo, setPhoto] = useState<PhotoData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const form = useForm<EditFields>({
    resolver: zodResolver(editFieldsSchema),
    defaultValues: {
      title: "",
      description: "",
      altText: "",
      category: PHOTO_CATEGORIES[0],
      tags: "",
      location: "",
    },
  });

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      try {
        const token = await user.getIdToken();
        const response = await fetch(`/api/dashboard?photoId=${encodeURIComponent(photoId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const body = photoDetailResponseSchema.parse(await readApiJson(response));
        if (!active) return;
        const item = body.photo;
        setPhoto(item);
        form.reset({
          title: item.title,
          description: item.description,
          altText: item.altText,
          category: item.category,
          tags: item.tags.join(", "),
          location: item.location,
        });
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load photograph.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [form, photoId, user]);

  async function save(values: EditFields) {
    if (!user || !photo) return;
    setError("");
    setNotice("");
    const parsed = photoMetadataSchema.safeParse({
      ...values,
      tags: values.tags.split(",").map((tag) => tag.trim().replace(/^#/, "").toLowerCase()).filter(Boolean),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the photograph details.");
      return;
    }
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/photos/${encodeURIComponent(photo.id)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      await readApiJson(response);
      setNotice("Photograph updated.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Photograph could not be updated.");
    }
  }

  async function remove() {
    if (!user || !photo || !window.confirm("Delete this photograph? This cannot be undone.")) return;
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/photos/${encodeURIComponent(photo.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      await readApiJson(response);
      router.push("/dashboard");
      router.refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Photograph could not be deleted.");
    }
  }

  if (loading) return <div className="page-shell"><div aria-label="Loading photograph" className="skeleton-card" /></div>;
  if (error && !photo) return <section className="page-shell"><p className="form-error" role="alert">{error}</p><Link className="text-link" href="/dashboard">Back to your studio</Link></section>;
  if (!photo) return null;

  return (
    <section className="page-shell">
      <header className="page-heading">
        <div><span className="eyebrow">Manage your work</span><h1>Edit photograph</h1><p>Update photograph details. Moderators manage publication status.</p></div>
        <button className="button button-outline" onClick={remove} type="button"><Trash2 size={15} /> Delete photograph</button>
      </header>
      <div className="upload-layout">
        <div className="photo-edit-preview"><Image alt={photo.altText} fill sizes="(max-width: 720px) 100vw, 55vw" src={photo.imageUrl} unoptimized={photo.visibility === "private"} /></div>
        <form onSubmit={form.handleSubmit(save)}>
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="form-success" role="status">{notice}</p>}
          <p className="photo-status">Status: <strong>{photo.status}</strong></p>
          {photo.rejectionReason && <p className="form-error">Reason: {photo.rejectionReason}</p>}
          <div className="field"><label htmlFor="editTitle">Title</label><input id="editTitle" maxLength={120} {...form.register("title")} />{form.formState.errors.title && <span className="field-error">{form.formState.errors.title.message}</span>}</div>
          <div className="field"><label htmlFor="editDescription">Description</label><textarea id="editDescription" maxLength={2000} {...form.register("description")} /></div>
          <div className="field"><label htmlFor="editAlt">Image description (alt text)</label><input id="editAlt" maxLength={250} {...form.register("altText")} />{form.formState.errors.altText && <span className="field-error">{form.formState.errors.altText.message}</span>}</div>
          <div className="field"><label htmlFor="editCategory">Category</label><select id="editCategory" {...form.register("category")}>{PHOTO_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></div>
          <div className="field"><label htmlFor="editTags">Tags</label><input id="editTags" {...form.register("tags")} /></div>
          <div className="field"><label htmlFor="editLocation">Location</label><input id="editLocation" maxLength={120} {...form.register("location")} /></div>
          <button className="button form-submit" disabled={form.formState.isSubmitting} type="submit">{form.formState.isSubmitting ? "Saving…" : "Save changes"}</button>
        </form>
      </div>
    </section>
  );
}

export function PhotoEditForm() {
  return <AuthGate><PhotoEditor /></AuthGate>;
}
