import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";

export const metadata: Metadata = { title: "My studio", robots: { index: false, follow: false } };

export default function DashboardPage() {
  return <Dashboard />;
}
