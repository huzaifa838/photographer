import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConfigNotice } from "@/components/config-notice";
import { DataNotice } from "@/components/data-notice";
import { PublicPhotoFeed } from "@/components/public-photo-feed";
import { SearchForm } from "@/components/search-form";
import { getPublicPhotos } from "@/lib/data";

export const metadata: Metadata = {
  title: "Search photographs",
  description: "Search public photographs by subject, category, tag, or place.",
};

async function SearchExperience({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 80);
  await connection();
  const result = query ? await getPublicPhotos({ search: query, pageSize: 24 }) : null;

  return (
    <>
      <header className="page-heading page-heading-centered">
        <span className="eyebrow">Find your next frame</span>
        <h1>Search the gallery</h1>
        <p>Search public photographs by the things, places, and moments you’re curious about.</p>
        <SearchForm initialQuery={query} large />
      </header>
      {!query && (
        <div className="empty-gallery">
          <h2>Start with a subject, place, or feeling.</h2>
          <p>Search terms match photograph titles, descriptions, categories, locations, and tags.</p>
        </div>
      )}
      {query && result && !result.configured && <ConfigNotice />}
      {query && result?.configured && result.error && <DataNotice message={result.error} />}
      {query && result?.configured && (
        !result.error && <>
          <p className="search-results-caption">Showing public photographs matching “{query}”.</p>
          <PublicPhotoFeed
            initialPhotos={result.photos}
            initialCursor={result.nextCursor}
            search={query}
            emptyTitle={`No photographs found for “${query}”.`}
            emptyCopy="Try another search, or explore categories to find a new perspective."
          />
        </>
      )}
    </>
  );
}

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  return (
    <section className="page-shell">
      <Suspense fallback={<div className="skeleton-card" />}>
        <SearchExperience searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
