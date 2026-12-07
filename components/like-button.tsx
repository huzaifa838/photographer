"use client";

import { doc, getDoc, serverTimestamp, setDoc, deleteDoc } from "firebase/firestore";
import { Heart } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { getFirebaseDb } from "@/lib/firebase/client";

export function LikeButton({ photoId }: { photoId: string }) {
  const { user, configured } = useAuth();
  const [likedBy, setLikedBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const liked = Boolean(user && likedBy === user.uid);
  const likeId = user ? `${photoId}_${user.uid}` : "";

  useEffect(() => {
    let active = true;
    if (!user || !configured) return;
    void getDoc(doc(getFirebaseDb(), "likes", likeId))
      .then((snapshot) => {
        if (active) setLikedBy(snapshot.exists() ? user.uid : "");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load like status.");
      });
    return () => { active = false; };
  }, [configured, likeId, user]);

  async function toggleLike() {
    if (!user || !configured || busy) return;
    setBusy(true);
    setError("");
    try {
      const reference = doc(getFirebaseDb(), "likes", likeId);
      if (liked) {
        await deleteDoc(reference);
        setLikedBy("");
      } else {
        await setDoc(reference, {
          photoId,
          userId: user.uid,
          createdAt: serverTimestamp(),
        });
        setLikedBy(user.uid);
      }
    } catch (likeError) {
      setError(likeError instanceof Error ? likeError.message : "Your like could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="like-control">
    <button
      aria-label={liked ? "Unlike photograph" : "Like photograph"}
      aria-pressed={liked}
      className={`like-button${liked ? " is-liked" : ""}`}
      disabled={!user || !user.emailVerified || busy}
      onClick={toggleLike}
      title={!user ? "Sign in to like photographs" : !user.emailVerified ? "Verify your email address to like photographs" : undefined}
      type="button"
    >
      <Heart fill={liked ? "currentColor" : "none"} size={18} />
      <span>{liked ? "Liked" : "Like"}</span>
    </button>
      {error && <span className="like-error" role="alert">{error}</span>}
    </span>
  );
}
