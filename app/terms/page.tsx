import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <LegalPage eyebrow="Using Stillframe" title="Terms of service" intro="Guidelines for participating in an independent photography community.">
      <h2>Your account</h2>
      <p>You are responsible for activity under your account and for keeping your sign-in credentials secure. Provide a valid email address, verify it before uploading, and use a username and profile that do not impersonate another person.</p>
      <h2>Your photographs and permissions</h2>
      <p>You retain ownership of photographs you create. By choosing public visibility, you authorize Stillframe to store, optimize, display, and distribute the photograph and its accompanying metadata so visitors and search engines can view it. You are responsible for having the rights and permissions needed to upload and share the material. Private visibility is intended to restrict discovery and delivery, not to replace a secure backup or professional confidentiality system.</p>
      <h2>Acceptable use</h2>
      <p>Do not upload unlawful material, violate another person’s privacy or intellectual-property rights, harass people, misrepresent authorship, or attempt to bypass access controls or disrupt the service. Content may be restricted or removed in response to a valid report or legal requirement.</p>
      <h2>Availability and changes</h2>
      <p>The service is provided as available and may change as it is maintained. No uninterrupted availability, search-engine indexing, or particular search ranking is promised.</p>
      <h2>Contact and legal review</h2>
      <p>Before launch, the operator should replace this template with terms reviewed for the deployment’s jurisdiction and publish a monitored contact address.</p>
    </LegalPage>
  );
}
