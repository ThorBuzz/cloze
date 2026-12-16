import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let adminApp: App | null = null;
let adminAuth: Auth | null = null;
let adminFirestore: Firestore | null = null;

export function getFirebaseAdminApp() {
  if (adminApp) return adminApp;
  if (getApps().length) {
    adminApp = getApps()[0]!;
    return adminApp;
  }

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const projectId = process.env.FIREBASE_PROJECT_ID || "quecreator-22932";

  if (serviceAccountJson) {
    adminApp = initializeApp({
      credential: cert(JSON.parse(serviceAccountJson)),
      projectId,
    });
  } else {
    adminApp = initializeApp({ projectId });
  }

  return adminApp;
}

function lazyProxy<T extends object>(resolve: () => T): T {
  return new Proxy({} as T, {
    get(_target, property) {
      const instance = resolve();
      const value = Reflect.get(instance, property, instance);
      return typeof value === "function" ? value.bind(instance) : value;
    },
  });
}

export const firebaseAdminApp = lazyProxy(() => getFirebaseAdminApp());
export const firebaseAdminAuth = lazyProxy(() => {
  if (!adminAuth) adminAuth = getAuth(getFirebaseAdminApp());
  return adminAuth;
});
export const firestore = lazyProxy(() => {
  if (!adminFirestore) adminFirestore = getFirestore(getFirebaseAdminApp());
  return adminFirestore;
});
