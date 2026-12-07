"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <main className="global-error">
          <span>Stillframe</span>
          <h1>The platform couldn’t load.</h1>
          <p>Try again. If this keeps happening, contact the site operator.</p>
          <button onClick={reset} type="button">Try again</button>
        </main>
      </body>
    </html>
  );
}
