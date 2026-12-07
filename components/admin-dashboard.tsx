"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AuthGate } from "@/components/auth-gate";
import { useAuth } from "@/components/auth-provider";
import { readApiJson } from "@/lib/api-client";
import {
  adminOverviewSchema,
  adminPhotoPageSchema,
  adminUsersPageSchema,
  adminPhotoStatusSchema,
} from "@/lib/validation";
import type { z } from "zod";

type AdminTab = "overview" | "pending" | "published" | "rejected" | "all" | "users";
type PhotoFilter = z.infer<typeof adminPhotoStatusSchema>;
type AdminPhoto = z.infer<typeof adminPhotoPageSchema>["photos"][number];
type AdminUser = z.infer<typeof adminUsersPageSchema>["users"][number];
type Overview = z.infer<typeof adminOverviewSchema>;

const tabs: { id: AdminTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "pending", label: "Pending photographs" },
  { id: "published", label: "Approved photographs" },
  { id: "rejected", label: "Rejected photographs" },
  { id: "all", label: "All photographs" },
  { id: "users", label: "User management" },
];

function AdminContent() {
  const { user, isAdmin, refreshClaims } = useAuth();
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [userPageToken, setUserPageToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = useState("");

  const request = useCallback(async (path: string, init?: RequestInit) => {
    if (!user) throw new Error("Sign in to continue.");
    const token = await user.getIdToken();
    const response = await fetch(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });
    return readApiJson(response);
  }, [user]);

  const loadOverview = useCallback(async () => {
    const result = adminOverviewSchema.parse(await request("/api/admin/overview"));
    setOverview(result);
  }, [request]);

  const loadPhotos = useCallback(async (
    status: PhotoFilter,
    nextCursor?: string,
    append = false,
  ) => {
    const params = new URLSearchParams({ status });
    if (nextCursor) params.set("cursor", nextCursor);
    const result = adminPhotoPageSchema.parse(
      await request(`/api/admin/photos?${params.toString()}`),
    );
    setPhotos((current) => append ? [...current, ...result.photos] : result.photos);
    setCursor(result.nextCursor);
  }, [request]);

  const loadUsers = useCallback(async (pageToken?: string, append = false) => {
    const params = new URLSearchParams();
    if (pageToken) params.set("pageToken", pageToken);
    const result = adminUsersPageSchema.parse(
      await request(`/api/admin/users${params.size ? `?${params.toString()}` : ""}`),
    );
    setUsers((current) => append ? [...current, ...result.users] : result.users);
    setUserPageToken(result.nextPageToken);
  }, [request]);

  useEffect(() => {
    let active = true;
    async function checkClaims() {
      if (!user) {
        setClaimsLoading(false);
        return;
      }
      if (isAdmin) {
        setClaimsLoading(false);
        return;
      }
      try {
        await refreshClaims();
      } catch {
        if (active) setError("Your administrator access could not be verified. Sign in again and retry.");
      } finally {
        if (active) setClaimsLoading(false);
      }
    }
    void checkClaims();
    return () => { active = false; };
  }, [isAdmin, refreshClaims, user]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const load = tab === "overview"
      ? loadOverview
      : tab === "users"
        ? () => loadUsers()
        : () => loadPhotos(tab as PhotoFilter);
    void load()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load moderation data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [isAdmin, loadOverview, loadPhotos, loadUsers, tab]);

  async function moderate(photo: AdminPhoto, action: "approve" | "reject") {
    setPendingAction(photo.id);
    setError("");
    setNotice("");
    try {
      await request(`/api/admin/photos/${encodeURIComponent(photo.id)}`, {
        method: "PATCH",
        body: JSON.stringify(action === "approve"
          ? { action }
          : { action, reason: reasons[photo.id] ?? "" }),
      });
      setNotice(action === "approve" ? "Photograph approved and published." : "Photograph rejected.");
      await Promise.all([
        loadOverview(),
        tab === "users" || tab === "overview" ? Promise.resolve() : loadPhotos(tab as PhotoFilter),
      ]);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The moderation action failed.");
    } finally {
      setPendingAction("");
    }
  }

  async function loadMore() {
    setLoading(true);
    setError("");
    try {
      if (tab === "users") await loadUsers(userPageToken ?? undefined, true);
      else if (cursor) await loadPhotos(tab as PhotoFilter, cursor, true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the next page.");
    } finally {
      setLoading(false);
    }
  }

  if (claimsLoading) {
    return <section className="page-shell"><p role="status">Verifying administrator access…</p></section>;
  }
  if (!isAdmin) {
    return <section className="page-shell"><h1>Administrator access required</h1><p className="form-error" role="alert">{error || "This account does not have the administrator claim."}</p></section>;
  }

  return (
    <section className="page-shell">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Stillframe administration</span>
          <h1>Moderation studio</h1>
          <p>Review submissions and manage the community using your administrator account.</p>
        </div>
      </header>
      <nav aria-label="Administration sections" className="tab-row admin-tabs">
        {tabs.map((item) => (
          <button
            aria-pressed={tab === item.id}
            key={item.id}
            onClick={() => {
              setTab(item.id);
              setLoading(true);
              setError("");
              setNotice("");
            }}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </nav>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {tab === "overview" && overview && (
        <div className="admin-stat-grid">
          <Stat label="Registered users" value={overview.registeredUsers} />
          <Stat label="Total photographs" value={overview.totalPhotos} />
          <Stat label="Pending review" value={overview.pendingPhotos} />
          <Stat label="Published" value={overview.publishedPhotos} />
          <Stat label="Rejected" value={overview.rejectedPhotos} />
        </div>
      )}
      {tab === "users" && (
        <div className="admin-user-list">
          {users.map((account) => (
            <article className="admin-user-row" key={account.uid}>
              <div>
                <strong>{account.displayName || account.email || "Unnamed account"}</strong>
                <p>{account.email || "No email address"}{account.admin ? " · Admin" : ""}</p>
                <small>UID: {account.uid}</small>
              </div>
              <div className="admin-user-state">
                <span>{account.emailVerified ? "Email verified" : "Unverified"}</span>
                <span>{account.disabled ? "Disabled" : "Active"}</span>
              </div>
            </article>
          ))}
          {!loading && users.length === 0 && <p className="empty-gallery">No user accounts found.</p>}
        </div>
      )}
      {tab !== "overview" && tab !== "users" && (
        <div className="admin-photo-list">
          {photos.map((photo) => (
            <article className="admin-photo-card" key={photo.id}>
              <div className="admin-photo-image">
                <Image
                  alt={photo.altText}
                  fill
                  loading="lazy"
                  sizes="(max-width: 720px) 100vw, 360px"
                  src={photo.imageUrl}
                  unoptimized
                />
              </div>
              <div className="admin-photo-details">
                <div className="admin-photo-title">
                  <div>
                    <span className="eyebrow">{photo.category} · {photo.status}</span>
                    <h2>{photo.title}</h2>
                  </div>
                  <time dateTime={photo.createdAt}>{photo.createdAt ? new Date(photo.createdAt).toLocaleDateString() : "Date unavailable"}</time>
                </div>
                <p>{photo.description || photo.altText}</p>
                <dl>
                  <div><dt>Photographer</dt><dd>{photo.displayName} {photo.username && <Link href={`/photographers/${encodeURIComponent(photo.username)}`}>@{photo.username}</Link>}</dd></div>
                  <div><dt>Email</dt><dd>{photo.photographerEmail || "Not available"}</dd></div>
                  <div><dt>Photograph ID</dt><dd>{photo.id}</dd></div>
                  <div><dt>Visibility</dt><dd>{photo.visibility}</dd></div>
                </dl>
                {photo.rejectionReason && <p className="form-error">Rejection reason: {photo.rejectionReason}</p>}
                <div className="admin-photo-actions">
                  <a className="text-link" href={photo.imageUrl} rel="noreferrer" target="_blank">View full photograph</a>
                  {photo.status === "pending" && (
                    <>
                      <input
                        aria-label={`Optional rejection reason for ${photo.title}`}
                        maxLength={1000}
                        onChange={(event) => setReasons((current) => ({ ...current, [photo.id]: event.target.value }))}
                        placeholder="Optional rejection reason"
                        value={reasons[photo.id] ?? ""}
                      />
                      <button className="button button-outline" disabled={pendingAction === photo.id} onClick={() => void moderate(photo, "reject")} type="button">
                        {pendingAction === photo.id ? "Saving…" : "Reject"}
                      </button>
                      <button className="button" disabled={pendingAction === photo.id} onClick={() => void moderate(photo, "approve")} type="button">
                        {pendingAction === photo.id ? "Saving…" : "Approve"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
          {!loading && photos.length === 0 && <p className="empty-gallery">No photographs in this section.</p>}
        </div>
      )}
      {loading && <p role="status">Loading moderation data…</p>}
      {((tab === "users" && userPageToken) || (tab !== "overview" && tab !== "users" && cursor)) && (
        <div className="load-more">
          <button className="button button-outline" disabled={loading} onClick={() => void loadMore()} type="button">
            {loading ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <article className="admin-stat"><strong>{value}</strong><span>{label}</span></article>;
}

export function AdminDashboard() {
  return <AuthGate><AdminContent /></AuthGate>;
}
