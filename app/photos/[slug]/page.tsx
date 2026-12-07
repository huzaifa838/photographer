import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MapPin } from "lucide-react";
import { Suspense } from "react";
import { ConfigNotice } from "@/components/config-notice";
import { LikeButton } from "@/components/like-button";
import { PhotoReportForm } from "@/components/photo-report-form";
import { PhotoGrid } from "@/components/photo-grid";
import { SharePhotoButton } from "@/components/share-photo-button";
import { getPublicPhoto, getPublicPhotos } from "@/lib/data";
import { getSiteUrl } from "@/lib/sitemap";

type PhotoPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PhotoPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicPhoto(slug);
  if (!result.configured || !result.photo) {
    return { title: "Photograph not found", robots: { index: false, follow: false } };
  }
  const { photo } = result;
  const canonical = `/photos/${photo.id}`;
  const title = `${photo.title} by ${photo.displayName}`;
  const description =
    photo.description.slice(0, 155) ||
    `${photo.altText} — a photograph by ${photo.displayName} on Stillframe.`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      images: [{ url: photo.imageUrl, alt: photo.altText }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [photo.imageUrl],
    },
    keywords: [photo.category, ...photo.tags],
  };
}

function jsonLd(value: object) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

async function PhotoContent({ params }: PhotoPageProps) {
  const { slug } = await params;
  await connection();
  const result = await getPublicPhoto(slug);
  if (!result.configured) return <ConfigNotice />;
  if (!result.photo) notFound();

  const { photo } = result;
  const siteUrl = getSiteUrl();
  const canonical = `${siteUrl}/photos/${photo.id}`;
  const relatedResult = await getPublicPhotos({ category: photo.category, pageSize: 8 });
  const relatedPhotos = relatedResult.configured && !relatedResult.error
    ? relatedResult.photos.filter((item) => item.id !== photo.id).slice(0, 6)
    : [];
  const imageObject = {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    name: photo.title,
    description: photo.description || photo.altText,
    caption: photo.title,
    contentUrl: photo.imageUrl,
    creator: {
      "@type": "Person",
      name: photo.displayName,
      url: `${siteUrl}/photographers/${photo.username}`,
    },
    creditText: photo.displayName,
    datePublished: photo.createdAt,
    keywords: [photo.category, ...photo.tags].join(", "),
    url: canonical,
  };
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Explore", item: `${siteUrl}/explore` },
      { "@type": "ListItem", position: 3, name: photo.title, item: canonical },
    ],
  };

  return (
    <>
    <article className="photo-detail">
      <nav aria-label="Breadcrumb" className="breadcrumbs">
        <Link href="/">Home</Link><span aria-hidden="true">/</span>
        <Link href="/explore">Explore</Link><span aria-hidden="true">/</span>
        <span aria-current="page">{photo.title}</span>
      </nav>
      <div className="photo-detail-layout">
        <div className="photo-detail-image">
          <Image
            alt={photo.altText}
            fill
            preload
            sizes="(max-width: 800px) 100vw, 70vw"
            src={photo.imageUrl}
          />
        </div>
        <aside className="photo-detail-info">
          <span className="eyebrow">{photo.category}</span>
          <h1>{photo.title}</h1>
          <div className="photo-detail-meta">
            {photo.location && <span><MapPin size={13} /> {photo.location}</span>}
            <time dateTime={photo.createdAt}>{photo.createdAt ? new Date(photo.createdAt).toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" }) : ""}</time>
          </div>
          {photo.description && <p className="photo-detail-description">{photo.description}</p>}
          <div className="detail-photographer">
            <span className="photographer-avatar">
              {photo.profilePhotoUrl ? <Image alt="" fill sizes="38px" src={photo.profilePhotoUrl} /> : photo.displayName.slice(0, 1).toUpperCase()}
            </span>
            <Link href={`/photographers/${photo.username}`}>
              <strong>{photo.displayName}</strong>
              <small>@{photo.username}</small>
            </Link>
          </div>
          {photo.tags.length > 0 && (
            <div className="tag-list" aria-label="Photograph tags">
              {photo.tags.map((tag) => <Link className="tag-chip" href={`/search?q=${encodeURIComponent(tag)}`} key={tag}>#{tag}</Link>)}
            </div>
          )}
          <div className="detail-actions">
            <LikeButton photoId={photo.id} />
            <SharePhotoButton title={photo.title} />
            <PhotoReportForm photoId={photo.id} />
          </div>
        </aside>
      </div>
      <script dangerouslySetInnerHTML={{ __html: jsonLd(imageObject) }} type="application/ld+json" />
      <script dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs) }} type="application/ld+json" />
    </article>
    {relatedPhotos.length > 0 && (
      <section className="related-photos section-shell">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Keep exploring</span>
            <h2>More in {photo.category}</h2>
          </div>
          <Link className="text-link" href={`/explore?category=${encodeURIComponent(photo.category)}`}>
            View category
          </Link>
        </div>
        <PhotoGrid photos={relatedPhotos} />
      </section>
    )}
    </>
  );
}

export default function PhotoPage({ params }: PhotoPageProps) {
  return (
    <Suspense fallback={<div className="page-shell"><div className="skeleton-card" /></div>}>
      <PhotoContent params={params} />
    </Suspense>
  );
}
