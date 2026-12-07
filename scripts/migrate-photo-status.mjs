import { cert, initializeApp } from "firebase-admin/app";
import { FieldPath, getFirestore } from "firebase-admin/firestore";

const apply = process.argv.includes("--apply");
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  throw new Error("Firebase Admin credentials are not configured.");
}

const app = initializeApp({
  credential: cert({ projectId, clientEmail, privateKey }),
  projectId,
});
const db = getFirestore(app);
let cursor;
let scanned = 0;
let migrated = 0;

while (true) {
  let query = db.collection("photos")
    .orderBy(FieldPath.documentId())
    .limit(400);
  if (cursor) query = query.startAfter(cursor);
  const page = await query.get();
  if (page.empty) break;

  scanned += page.size;
  const legacyPhotos = page.docs.filter((photo) => photo.get("status") == null);
  if (apply && legacyPhotos.length) {
    const batch = db.batch();
    for (const photo of legacyPhotos) {
      batch.update(photo.ref, { status: "published" });
    }
    await batch.commit();
    migrated += legacyPhotos.length;
  } else if (!apply) {
    migrated += legacyPhotos.length;
  }

  cursor = page.docs.at(-1);
  if (page.size < 400) break;
}

console.info(
  apply
    ? `Photo status migration complete. Scanned ${scanned}; updated ${migrated}.`
    : `Dry run complete. Scanned ${scanned}; would update ${migrated}. Run again with --apply to write status fields.`,
);
await app.delete();
