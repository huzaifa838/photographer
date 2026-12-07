import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { initializeFirestore } from "firebase-admin/firestore";

type FirebaseAdminServices = {
  auth: ReturnType<typeof getAuth>;
  db: ReturnType<typeof initializeFirestore>;
};

const globalForFirebaseAdmin = globalThis as typeof globalThis & {
  __stillframeAdminServices?: FirebaseAdminServices;
};

function getAdminCredentials() {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

export function isFirebaseAdminConfigured() {
  return getAdminCredentials() !== null;
}

export function getFirebaseAdmin() {
  if (globalForFirebaseAdmin.__stillframeAdminServices) {
    return globalForFirebaseAdmin.__stillframeAdminServices;
  }

  const credentials = getAdminCredentials();
  if (!credentials) {
    throw new Error(
      "Firebase Admin configuration is missing. Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY.",
    );
  }

  const app = getApps().find((candidate) => candidate.name === "photographer-admin") ??
    initializeApp(
      { credential: cert(credentials), projectId: credentials.projectId },
      "photographer-admin",
    );

  const services = {
    auth: getAuth(app),
    // Use REST transport for server routes instead of opening gRPC channels.
    db: initializeFirestore(app, { preferRest: true }),
  };
  globalForFirebaseAdmin.__stillframeAdminServices = services;
  return services;
}
