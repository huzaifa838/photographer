export default function Loading() {
  return (
    <div aria-label="Loading page" className="page-shell">
      <div className="skeleton-card" />
      <div aria-hidden="true" className="skeleton-grid">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
    </div>
  );
}
