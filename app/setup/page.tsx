import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Deployment setup", robots: { index: false, follow: false } };

export default function SetupPage() {
  return (
    <LegalPage eyebrow="For the deployment owner" title="Connect your services" intro="Stillframe uses real Firebase, Cloudinary, and Upstash services. No demo authentication or fake uploads are enabled.">
      <ol className="setup-list">
        <li><strong>Create a Firebase project.</strong> Enable Email/Password and Google sign-in, configure email verification, create Firestore in production mode, and register a web app. Put its API key, auth domain, project ID, and app ID in the <code>NEXT_PUBLIC_FIREBASE_*</code> variables. Add your production domain and both <code>localhost</code> and <code>127.0.0.1</code> under Authentication → Settings → Authorized domains.</li>
        <li><strong>Deploy the database permissions.</strong> Create a server service account with the minimum Firestore permissions needed, set the three <code>FIREBASE_ADMIN_*</code> variables as server-only secrets, then deploy <code>firestore.rules</code> and <code>firestore.indexes.json</code> using the Firebase CLI.</li>
        <li><strong>Configure Cloudinary uploads.</strong> Set the four <code>CLOUDINARY_*</code> server variables. Create a signed upload preset that accepts only JPG/JPEG, PNG, and WebP, limits files to 20 MB and dimensions to 10,000 px, and does not change uploaded dimensions. Enable authenticated image delivery; the server proxies private image bytes only after verifying the owner session.</li>
        <li><strong>Configure abuse protection.</strong> Create an Upstash Redis database and set <code>UPSTASH_REDIS_REST_URL</code> and <code>UPSTASH_REDIS_REST_TOKEN</code>. Profile creation is idempotent and works without Redis; profile edits, uploads, reports, and cleanup fail closed if rate limiting is unavailable.</li>
        <li><strong>Deploy on Vercel with Node.js 24.</strong> Add the same variables to the Vercel project as encrypted environment variables, set <code>NEXT_PUBLIC_SITE_URL</code> to the production HTTPS origin, and redeploy after configuring Firebase Authorized Domains and email templates.</li>
        <li><strong>Review launch policies.</strong> Customize the privacy, terms, and copyright pages with a real operator contact and jurisdiction-specific legal review. Test private-media delivery and the Firestore rules in a non-production Firebase project before launch.</li>
      </ol>
      <p>Never commit real credentials or paste them into source files. <code>.env.example</code> contains variable names only; keep actual values in an ignored local <code>.env.local</code> file and the deployment provider’s secret store.</p>
    </LegalPage>
  );
}
