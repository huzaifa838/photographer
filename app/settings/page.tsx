import type { Metadata } from "next";
import { ProfileSettings } from "@/components/profile-settings";

export const metadata: Metadata = { title: "Profile settings", robots: { index: false, follow: false } };

export default function SettingsPage() {
  return <ProfileSettings />;
}
