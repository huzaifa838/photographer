import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConfigNotice } from "@/components/config-notice";
import { DataNotice } from "@/components/data-notice";
import { PublicPhotoFeed } from "@/components/public-photo-feed";
import { getPublicPhotos } from "@/lib/data";
import { PHOTO_CATEGORIES } from "@/lib/photography";

export const metadata: Metadata = {
  title: "Explore photographs",
  description: "Explore original photographs shared by independent photographers.",
};

async function ExploreResults({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  await connection();
  const selectedCategory = PHOTO_CATEGORIES.find((item) => item === category);
  const result = await getPublicPhotos({ category: selectedCategory, pageSize: 24 });
  if (!result.configured) return <ConfigNotice />;
  if (result.error) return <DataNotice message={result.error} />;
  return (
    <>
      <div className="category-strip" aria-label="Filter by category">
        <Link className="category-pill" href="/explore">All work</Link>
        {PHOTO_CATEGORIES.map((item) => (
          <Link
            aria-current={item === selectedCategory ? "page" : undefined}
            className="category-pill"
            href={`/explore?category=${encodeURIComponent(item)}`}
            key={item}
          >
            {item}
          </Link>
        ))}
      </div>
      <PublicPhotoFeed
        initialPhotos={result.photos}
        initialCursor={result.nextCursor}
        category={selectedCategory}
        emptyTitle={selectedCategory ? `No ${selectedCategory.toLowerCase()} photographs yet.` : undefined}
      />
    </>
  );
}

function GallerySkeleton() {
  return <div aria-label="Loading photographs" className="skeleton-grid"><div className="skeleton-card" /><div className="skeleton-card" /><div className="skeleton-card" /></div>;
}

export default function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  return (
    <section className="page-shell">
      <header className="page-heading">
        <div>
          <span className="eyebrow">The open gallery</span>
          <h1>Explore</h1>
          <p>Discover original work from photographers who see the world a little differently.</p>
        </div>
      </header>
      <Suspense fallback={<GallerySkeleton />}>
        <ExploreResults searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
