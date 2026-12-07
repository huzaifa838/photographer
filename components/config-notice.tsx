import Link from "next/link";
import { Settings2 } from "lucide-react";

export function ConfigNotice() {
  return (
    <div className="config-notice" role="status">
      <Settings2 size={20} />
      <div>
        <strong>Platform setup is needed</strong>
        <p>Add the Firebase, Cloudinary, and Upstash environment variables from <code>.env.example</code>, then deploy the Firestore rules.</p>
      </div>
      <Link href="/setup">Setup guide</Link>
    </div>
  );
}
