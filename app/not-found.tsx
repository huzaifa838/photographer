import Link from "next/link";

export default function NotFound() {
  return (
    <section className="page-shell">
      <div className="empty-gallery">
        <span className="eyebrow">404 · Out of frame</span>
        <h1>This page isn’t here.</h1>
        <p>The photograph or photographer may have been removed, or the link may be incorrect.</p>
        <Link className="button" href="/explore">Explore photographs</Link>
      </div>
    </section>
  );
}
