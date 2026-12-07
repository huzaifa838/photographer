"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Camera, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { AuthGate } from "@/components/auth-gate";
import type { Photo } from "@/lib/photography";
import { readApiJson } from "@/lib/api-client";
import { dashboardResponseSchema } from "@/lib/validation";

type DashboardData = {
  profile: {
    username: string;
    displayName: string;
    bio: string;
    location: string;
    profilePhotoUrl: string;
  } | null;
  photos: Photo[];
  nextCursor: string | null;
  stats: {
    total: number;
    pending: number;
    published: number;
    rejected: number;
  };
};

function Studio() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [publishingId, setPublishingId] = useState("");
  const [publishError, setPublishError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/dashboard", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const body = dashboardResponseSchema.parse(await readApiJson(response));
        if (active) setData(body);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load your studio.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [user]);

  async function loadMore() {
    if (!user || !data?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(
        `/api/dashboard?cursor=${encodeURIComponent(data.nextCursor)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const page = dashboardResponseSchema.parse(await readApiJson(response));
      setData((current) => current && ({
        ...current,
        photos: [...current.photos, ...page.photos],
        nextCursor: page.nextCursor,
      }));
    } catch (loadError) {
      setMoreError(loadError instanceof Error ? loadError.message : "Could not load more photographs.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function publishPhoto(photo: Photo) {
    if (!user || publishingId) return;
    setPublishingId(photo.id);
    setPublishError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/photos/${encodeURIComponent(photo.id)}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const published = z.object({
        status: z.literal("published"),
        visibility: z.literal("public"),
        imageUrl: z.string().url(),
      }).parse(await readApiJson(response));
      setData((current) => {
        if (!current) return current;
        const existing = current.photos.find((item) => item.id === photo.id);
        if (!existing || existing.status !== "pending") return current;
        return {
          ...current,
          photos: current.photos.map((item) =>
            item.id === photo.id
              ? { ...item, ...published }
              : item,
          ),
          stats: {
            ...current.stats,
            pending: Math.max(0, current.stats.pending - 1),
            published: current.stats.published + 1,
          },
        };
      });
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "Could not publish this photograph.");
    } finally {
      setPublishingId("");
    }
  }

  if (loading) return <div className="page-shell"><div aria-label="Loading your photographs" className="skeleton-grid"><div className="skeleton-card" /><div className="skeleton-card" /><div className="skeleton-card" /></div></div>;
  if (error) return <section className="page-shell"><p className="form-error" role="alert">{error}</p></section>;

  return (
    <section className="page-shell">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Your creative space</span>
          <h1>My studio</h1>
          <p>Track submissions and manage the photographs you share with the community.</p>
        </div>
        <Link className="button" href="/upload"><Plus size={16} /> Upload photograph</Link>
      </header>
      {data?.profile && (
        <div className="dashboard-toolbar">
          <div className="dashboard-stats">
            <span><strong>{data.stats.total}</strong> total</span>
            <span><strong>{data.stats.pending}</strong> pending</span>
            <span><strong>{data.stats.published}</strong> published</span>
            <span><strong>{data.stats.rejected}</strong> rejected</span>
            <Link className="text-link" href={`/photographers/${data.profile.username}`}>View public profile <ArrowRight size={14} /></Link>
          </div>
          <Link className="text-link" href="/settings"><Pencil size={13} /> Edit profile</Link>
        </div>
      )}
      {!data?.profile && (
        <div className="config-notice" role="alert">
          <Camera size={19} />
          <div><strong>Finish your profile first</strong><p>Add a username and display name before sharing photographs.</p></div>
          <Link href="/settings">Set up profile</Link>
        </div>
      )}
      {data && (
        data.photos.length ? (
          <div className="photo-grid">
            {data.photos.map((photo) => (
              <article className="dashboard-photo" key={photo.id}>
                <Link aria-label={`Edit ${photo.title}`} className="photo-card-image" href={`/photos/${photo.id}/edit`} style={{ aspectRatio: `${photo.width}/${photo.height}` }}>
                  <Image alt={photo.altText} className="photo-image" fill loading="lazy" sizes="(max-width: 720px) 100vw, 33vw" src={photo.imageUrl} unoptimized={photo.visibility === "private"} />
                  <span className="photo-visibility">{photo.status}</span>
                  <span className="photo-edit-link"><Pencil size={14} /></span>
                </Link>
                <div className="photo-card-meta">
                  <span className="photographer-link">{photo.title}</span>
                  <span className="photo-location">{photo.category}</span>
                </div>
                {photo.rejectionReason && <p className="photo-rejection-reason">Rejected: {photo.rejectionReason}</p>}
                {photo.status === "pending" && (
                  <button
                    className="button button-outline button-small"
                    disabled={Boolean(publishingId)}
                    onClick={() => void publishPhoto(photo)}
                    type="button"
                  >
                    {publishingId === photo.id ? "Publishing…" : "Publish to Explore"}
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-gallery">
            <div className="empty-gallery-icon"><Camera size={23} /></div>
            <h2>Your gallery starts here.</h2>
            <p>Upload a photograph to add it to your studio and share it publicly in Explore.</p>
            <Link className="text-link" href="/upload">Upload your first photograph <ArrowRight size={15} /></Link>
          </div>
        )
      )}
      {publishError && <p className="form-error" role="alert">{publishError}</p>}
      {moreError && <p className="form-error" role="alert">{moreError}</p>}
      {data?.nextCursor && (
        <div className="load-more">
          <button className="button button-outline" disabled={loadingMore} onClick={loadMore} type="button">
            {loadingMore ? "Loading…" : "Load more photographs"}
          </button>
        </div>
      )}
    </section>
  );
}

export function Dashboard() {
  return <AuthGate><Studio /></AuthGate>;
}
