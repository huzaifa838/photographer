import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MapPin } from "lucide-react";
import { Suspense } from "react";
import { ConfigNotice } from "@/components/config-notice";
import { DataNotice } from "@/components/data-notice";
import { PhotoGrid } from "@/components/photo-grid";
import { getPublicPhotographer } from "@/lib/data";

type PhotographerPageProps = { params: Promise<{ username: string }> };

export async function generateMetadata({
  params,
}: PhotographerPageProps): Promise<Metadata> {
  const { username } = await params;
  const result = await getPublicPhotographer(username);
  if (!result.configured || !result.profile) {
    return { title: "Photographer not found", robots: { index: false, follow: false } };
  }
  const { profile } = result;
  const title = `${profile.displayName} (@${profile.username})`;
  const description =
    profile.bio ||
    `Discover photographs by ${profile.displayName} on Stillframe.`;
  const canonical = `/photographers/${profile.username}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "profile",
      title,
      description,
      url: canonical,
    },
  };
}

function jsonLd(value: object) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

async function PhotographerContent({ params }: PhotographerPageProps) {
  const { username } = await params;
  await connection();
  const result = await getPublicPhotographer(username);
  if (!result.configured) return <ConfigNotice />;
  if (!result.profile) notFound();

  const { profile, photos } = result;
  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.displayName,
    alternateName: `@${profile.username}`,
    description: profile.bio,
    url: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/photographers/${profile.username}`,
    image: profile.profilePhotoUrl || undefined,
    homeLocation: profile.location
      ? { "@type": "Place", name: profile.location }
      : undefined,
  };

  return (
    <section className="page-shell">
      <nav aria-label="Breadcrumb" className="breadcrumbs">
        <Link href="/">Home</Link><span aria-hidden="true">/</span>
        <Link href="/explore">Photographers</Link><span aria-hidden="true">/</span>
        <span aria-current="page">{profile.displayName}</span>
      </nav>
      <header className="profile-hero">
        <div className="profile-avatar">
          {profile.profilePhotoUrl
            ? <Image alt="" fill sizes="96px" src={profile.profilePhotoUrl} />
            : profile.displayName.slice(0, 1).toUpperCase()}
        </div>
        <div>
          <span className="profile-username">@{profile.username}</span>
          <h1>{profile.displayName}</h1>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          {profile.location && <span className="profile-place"><MapPin size={13} />{profile.location}</span>}
        </div>
      </header>
      <div className="section-heading">
        <div><span className="eyebrow">Selected frames</span><h2>Photographs</h2></div>
        <span className="photo-count">{photos.length} public {photos.length === 1 ? "photograph" : "photographs"}</span>
      </div>
      {result.error ? (
        <DataNotice message={result.error} />
      ) : (
        <PhotoGrid
          emptyTitle="No public photographs yet."
          emptyCopy="This photographer hasn’t shared any public work yet."
          photos={photos}
        />
      )}
      <script dangerouslySetInnerHTML={{ __html: jsonLd(person) }} type="application/ld+json" />
    </section>
  );
}

export default function PhotographerPage({ params }: PhotographerPageProps) {
  return (
    <Suspense fallback={<div className="page-shell"><div className="skeleton-card" /></div>}>
      <PhotographerContent params={params} />
    </Suspense>
  );
}
