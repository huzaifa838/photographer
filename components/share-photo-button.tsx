"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

export function SharePhotoButton({ title }: { title: string }) {
  const [message, setMessage] = useState("");

  async function sharePhoto() {
    setMessage("");
    try {
      const url = window.location.href;
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      if (!navigator.clipboard) {
        throw new Error("Sharing is not available in this browser.");
      }
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage(error instanceof Error ? error.message : "The link could not be shared.");
    }
  }

  return (
    <span className="share-control">
      <button className="button button-outline button-small" onClick={sharePhoto} type="button">
        <Share2 size={14} /> Share
      </button>
      {message && <span aria-live="polite" className="share-message">{message}</span>}
    </span>
  );
}
