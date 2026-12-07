import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage eyebrow="The details" title="Privacy policy" intro="A clear explanation of the account and photograph information Stillframe processes.">
      <h2>Information we process</h2>
      <p>When you create an account, Firebase Authentication processes your email address and account credentials. Stillframe stores your username, display name, profile details, and photographs and related metadata that you choose to provide. Passwords are handled by Firebase Authentication and are not stored in Stillframe’s Firestore data.</p>
      <h2>Public and private photographs</h2>
      <p>Photographs marked public, their titles, descriptions, tags, location details, and photographer profile are visible to visitors and may be indexed by search engines. Private photographs are excluded from public pages and sitemaps. Private image files use Cloudinary authenticated delivery and are streamed through an owner-verified, same-origin endpoint; signed Cloudinary URLs are not sent to other visitors. Do not include sensitive information in a photograph or its metadata if you do not want it processed by our service providers.</p>
      <h2>Service providers and security</h2>
      <p>Firebase provides authentication and database infrastructure, Cloudinary stores and delivers image files, and Upstash supports abuse-prevention rate limits. These providers process information to operate the service. We use access controls and server-side validation, but no internet service can guarantee absolute security.</p>
      <h2>Retention and your choices</h2>
      <p>You can edit or remove your photographs and update your profile through your studio. Deleting a photograph removes its Firestore record and requests deletion of its Cloudinary asset. Account deletion is not currently self-service; contact the service operator using the contact details configured for your deployment to request account and data deletion.</p>
      <h2>Cookies and analytics</h2>
      <p>Firebase Authentication uses browser storage to maintain your sign-in state. This starter does not add advertising cookies or third-party analytics.</p>
      <h2>Policy updates</h2>
      <p>This policy should be reviewed and customized by the operator before launch to include a real privacy contact, applicable jurisdictional disclosures, and any additional processors enabled for the deployment.</p>
    </LegalPage>
  );
}
