import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { PhotoUploadForm } from "@/components/photo-upload-form";

export const metadata: Metadata = { title: "Upload photograph", robots: { index: false, follow: false } };

export default function UploadPage() {
  return (
    <AuthGate redirectTo="/upload">
      <section className="page-shell">
        <header className="page-heading">
          <div>
            <span className="eyebrow">Share a moment</span>
            <h1>Upload a photograph</h1>
            <p>Give your photograph a title, add context, and choose how it’s shared.</p>
          </div>
        </header>
        <PhotoUploadForm />
      </section>
    </AuthGate>
  );
}
