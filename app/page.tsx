import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowDown, ArrowRight } from "lucide-react";
import { ConfigNotice } from "@/components/config-notice";
import { DataNotice } from "@/components/data-notice";
import { PublicPhotoFeed } from "@/components/public-photo-feed";
import { SearchForm } from "@/components/search-form";
import { getPublicPhotos } from "@/lib/data";
import { PHOTO_CATEGORIES } from "@/lib/photography";

async function HomePhotos() {
  await connection();
  const result = await getPublicPhotos({ pageSize: 24 });
  if (!result.configured) return <ConfigNotice />;
  if (result.error) return <DataNotice message={result.error} />;
  return <PublicPhotoFeed initialPhotos={result.photos} initialCursor={result.nextCursor} />;
}

function GallerySkeleton() {
  return <div aria-label="Loading photographs" className="skeleton-grid"><div className="skeleton-card" /><div className="skeleton-card" /><div className="skeleton-card" /></div>;
}

export default function Home() {
  return (
    <>
      <section className="home-hero">
        <div aria-hidden="true" className="hero-orbit" />
        <span className="hero-eyebrow">A community for photography</span>
        <h1>Look closer.<br /><em>Feel more.</em></h1>
        <p className="hero-copy">A place for independent photographers to share the frames they can’t forget — and for everyone else to find a new way of seeing.</p>
        <SearchForm large />
        <div className="hero-actions">
          <Link className="button" href="/explore">Explore photographs <ArrowRight size={16} /></Link>
          <Link className="button button-outline" href="/register">Share your work</Link>
        </div>
        <Link aria-label="Scroll to community photographs" className="hero-scroll" href="#community">Scroll to explore <ArrowDown size={13} /></Link>
      </section>

      <section className="section-shell" id="community">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Fresh perspectives</span>
            <h2>From the community</h2>
            <p>Original photographs shared by people around the world.</p>
          </div>
          <Link className="text-link" href="/explore">View all <ArrowRight size={15} /></Link>
        </div>
        <Suspense fallback={<GallerySkeleton />}>
          <HomePhotos />
        </Suspense>
        <div className="category-strip" aria-label="Explore photography categories">
          {PHOTO_CATEGORIES.map((category) => (
            <Link className="category-pill" href={`/explore?category=${encodeURIComponent(category)}`} key={category}>{category}</Link>
          ))}
        </div>
        <div className="community-banner">
          <div>
            <span className="eyebrow">Your point of view matters</span>
            <h2>Make room for your next frame.</h2>
            <p>Build your profile, share your photographs, and find your people.</p>
          </div>
          <Link className="button" href="/register">Join Stillframe <ArrowRight size={16} /></Link>
        </div>
      </section>
    </>
  );
}
