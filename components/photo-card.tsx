import Image from "next/image";
import Link from "next/link";
import { MapPin } from "lucide-react";
import type { PublicPhoto } from "@/lib/photography";

export function PhotoCard({ photo }: { photo: PublicPhoto }) {
  return (
    <article className="photo-card">
      <Link
        aria-label={`View ${photo.title} by ${photo.displayName}`}
        className="photo-card-image"
        href={`/photos/${photo.id}`}
        style={{ aspectRatio: `${photo.width}/${photo.height}` }}
      >
        <Image
          alt={photo.altText}
          className="photo-image"
          fill
          loading="lazy"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          src={photo.imageUrl}
        />
        <span className="photo-card-overlay">
          <span>{photo.title}</span>
          <span className="photo-card-category">{photo.category}</span>
        </span>
      </Link>
      <div className="photo-card-meta">
        <Link className="photographer-link" href={`/photographers/${photo.username}`}>
          <span className="photographer-avatar">
            {photo.profilePhotoUrl ? (
              <Image alt="" fill sizes="30px" src={photo.profilePhotoUrl} />
            ) : (
              photo.displayName.slice(0, 1).toUpperCase()
            )}
          </span>
          <span>{photo.displayName}</span>
        </Link>
        {photo.location && <span className="photo-location"><MapPin size={13} />{photo.location}</span>}
      </div>
    </article>
  );
}
