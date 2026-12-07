import type { Metadata } from "next";
import { PhotoEditForm } from "@/components/photo-edit-form";

export const metadata: Metadata = { title: "Edit photograph", robots: { index: false, follow: false } };

export default function EditPhotographPage() {
  return <PhotoEditForm />;
}
