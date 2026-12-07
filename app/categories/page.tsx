import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PHOTO_CATEGORIES } from "@/lib/photography";

export const metadata: Metadata = {
  title: "Photography categories",
  description: "Browse the Stillframe community by photography category.",
};

export default function CategoriesPage() {
  return (
    <section className="page-shell">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Find a point of view</span>
          <h1>Browse by category</h1>
          <p>Follow a subject, find a new interest, or let a different perspective surprise you.</p>
        </div>
      </header>
      <div className="category-directory">
        {PHOTO_CATEGORIES.map((category, index) => (
          <Link className="category-directory-item" href={`/explore?category=${encodeURIComponent(category)}`} key={category}>
            <span className="category-index">0{index + 1}</span>
            <span>{category}</span>
            <ArrowUpRight size={16} />
          </Link>
        ))}
      </div>
    </section>
  );
}
