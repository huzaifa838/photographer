import Link from "next/link";
import { Camera, Compass } from "lucide-react";
import type { PublicPhoto } from "@/lib/photography";
import { PhotoCard } from "@/components/photo-card";

export function PhotoGrid({
  photos,
  emptyTitle = "The next frame could be yours.",
  emptyCopy = "There are no public photographs here yet. Join the community and share a view of your world.",
}: {
  photos: PublicPhoto[];
  emptyTitle?: string;
  emptyCopy?: string;
}) {
  if (!photos.length) {
    return (
      <div className="empty-gallery">
        <div className="empty-gallery-icon"><Camera size={24} strokeWidth={1.5} /></div>
        <h2>{emptyTitle}</h2>
        <p>{emptyCopy}</p>
        <Link className="text-link" href="/explore">Explore the community <Compass size={15} /></Link>
      </div>
    );
  }
  return (
    <div className="photo-grid">
      {photos.map((photo) => <PhotoCard key={photo.id} photo={photo} />)}
    </div>
  );
}
