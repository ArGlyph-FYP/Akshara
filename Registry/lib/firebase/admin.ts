import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { readServiceAccount } from "./credentials";

export { readServiceAccount };

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const { status, account } = readServiceAccount();
  if (status !== "ok" && status !== "emulator" && process.env.NODE_ENV === "production") {
    console.error(`[akshara] FIREBASE_SERVICE_ACCOUNT is ${status}; Firestore/Storage calls will fail.`);
  }
  return initializeApp({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    // Without a service account, Application Default Credentials are tried (works on Google Cloud, not Vercel).
    ...(account ? { credential: cert(account) } : {}),
  });
}

// Kept on globalThis because Next.js can load this module more than once (server bundles, dev reloads),
// while firebase-admin itself is a single shared instance and settings() may only be called once.
const g = globalThis as typeof globalThis & { __aksharaDb?: Firestore };

export function adminDb(): Firestore {
  if (!g.__aksharaDb) {
    const db = getFirestore(app());
    try {
      db.settings({
        ignoreUndefinedProperties: true,
        // HTTP instead of gRPC: much quicker cold starts on serverless (the gRPC stack is never loaded),
        // and nothing here needs gRPC-only features (realtime listeners). Kept off for the local emulators.
        preferRest: !process.env.FIRESTORE_EMULATOR_HOST,
      });
    } catch {
      // Already configured by another copy of this module.
    }
    g.__aksharaDb = db;
  }
  return g.__aksharaDb;
}

export const adminAuth = () => getAuth(app());
export const adminBucket = () => getStorage(app()).bucket();

/** True when running against the local Storage emulator (where signed URLs can't be created). */
export const storageEmulated = () => !!process.env.FIREBASE_STORAGE_EMULATOR_HOST;
