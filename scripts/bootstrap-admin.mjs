import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("Usage: npm run bootstrap:admin -- <existing-verified-account-email>");
}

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
const auth = getAuth(app);
const db = getFirestore(app);
const user = await auth.getUserByEmail(email);
if (!user.emailVerified) {
  throw new Error("The administrator account must have a verified email address.");
}

const marker = db.collection("system").doc("adminBootstrap");
const reservation = await db.runTransaction(async (transaction) => {
  const snapshot = await transaction.get(marker);
  if (!snapshot.exists) {
    transaction.create(marker, {
      uid: user.uid,
      state: "reserved",
      createdAt: FieldValue.serverTimestamp(),
    });
    return "reserved";
  }
  if (snapshot.get("uid") !== user.uid) {
    throw new Error("Admin bootstrap has already been reserved for another account.");
  }
  if (snapshot.get("state") === "complete") return "complete";
  if (snapshot.get("state") !== "reserved") {
    throw new Error("Admin bootstrap marker has an invalid state.");
  }
  return "reserved";
});

if (reservation === "complete") {
  console.info("Admin bootstrap was already completed; no changes were made.");
} else {
  await auth.setCustomUserClaims(user.uid, {
    ...user.customClaims,
    admin: true,
  });
  await marker.update({
    state: "complete",
    completedAt: FieldValue.serverTimestamp(),
  });
  console.info("Admin claim configured. Sign out and sign in again to refresh the ID token.");
}

await app.delete();
