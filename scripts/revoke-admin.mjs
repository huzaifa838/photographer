import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("Usage: npm run revoke:admin -- <administrator-email>");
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
const target = await auth.getUserByEmail(email);
if (target.customClaims?.admin !== true) {
  console.info("The account does not have an administrator claim; no changes were made.");
  await app.delete();
} else {
  let pageToken;
  let anotherAdminExists = false;
  do {
    const page = await auth.listUsers(1000, pageToken);
    anotherAdminExists ||= page.users.some(
      (user) => user.uid !== target.uid && user.customClaims?.admin === true,
    );
    pageToken = page.pageToken;
  } while (pageToken && !anotherAdminExists);

  if (!anotherAdminExists) {
    throw new Error("Cannot revoke the last administrator. Grant another administrator first.");
  }

  const remainingClaims = { ...target.customClaims };
  delete remainingClaims.admin;
  await auth.setCustomUserClaims(target.uid, remainingClaims);
  await auth.revokeRefreshTokens(target.uid);
  console.info("Administrator claim revoked and refresh tokens invalidated.");
  await app.delete();
}
