"use client";

import { useState } from "react";
import type { PublicPhoto } from "@/lib/photography";
import { PhotoGrid } from "@/components/photo-grid";
import { readApiJson } from "@/lib/api-client";
import { publicPhotoPageSchema } from "@/lib/validation";

export function PublicPhotoFeed({
  initialPhotos,
  initialCursor,
  category,
  search,
  emptyTitle,
  emptyCopy,
}: {
  initialPhotos: PublicPhoto[];
  initialCursor: string | null;
  category?: string;
  search?: string;
  emptyTitle?: string;
  emptyCopy?: string;
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ cursor });
      if (category) params.set("category", category);
      if (search) params.set("search", search);
      const response = await fetch(`/api/public/photos?${params.toString()}`, { cache: "no-store" });
      const body = publicPhotoPageSchema.parse(await readApiJson(response));
      setPhotos((current) => [...current, ...body.photos]);
      setCursor(body.nextCursor);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load more photographs.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PhotoGrid photos={photos} emptyTitle={emptyTitle} emptyCopy={emptyCopy} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {cursor && (
        <div className="load-more">
          <button className="button button-outline" disabled={loading} onClick={loadMore} type="button">
            {loading ? "Loading…" : "Load more photographs"}
          </button>
        </div>
      )}
    </>
  );
}
