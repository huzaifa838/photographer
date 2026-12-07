import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Copyright and reporting" };

export default function CopyrightPage() {
  return (
    <LegalPage eyebrow="Help keep the community safe" title="Copyright & reporting" intro="Report photographs that may infringe copyright or violate community guidelines.">
      <h2>Report a photograph</h2>
      <p>Use the Report control on a public photograph page to send a category and supporting details. Reports are rate-limited and stored privately for review by the service operator. This starter does not include an administrator dashboard or automatic legal adjudication; configure a monitored support channel and define a timely review process before launch.</p>
      <h2>Copyright notices</h2>
      <p>If you believe content infringes your copyright, include the photograph URL, a description of the copyrighted work, your contact information, a good-faith statement that the use is unauthorized, and a statement that your notice is accurate and you are authorized to act. A notice submitted through the report form may not contain all details required by applicable law; add a designated copyright contact and formal notice process before public launch.</p>
      <h2>Respect for creators</h2>
      <p>Upload only photographs you made or are authorized to share. Do not remove attribution, reuse another photographer’s work without permission, or submit knowingly false reports.</p>
    </LegalPage>
  );
}
