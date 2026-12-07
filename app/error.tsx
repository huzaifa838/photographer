"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="page-shell">
      <div className="empty-gallery" role="alert">
        <span className="eyebrow">Something went wrong</span>
        <h1>This view couldn’t load.</h1>
        <p>Please try again. If the problem continues, share the reference code with the site operator.</p>
        {error.digest && <code className="error-digest">Reference: {error.digest}</code>}
        <button className="button" onClick={reset} type="button">Try again</button>
      </div>
    </section>
  );
}
