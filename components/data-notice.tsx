export function DataNotice({ message }: { message: string }) {
  return (
    <div className="empty-gallery" role="alert">
      <h2>Photographs are temporarily unavailable.</h2>
      <p>{message}</p>
    </div>
  );
}
