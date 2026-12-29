import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported, Analytics } from "firebase/analytics";
import {
  getAuth,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  RecaptchaVerifier,
  ConfirmationResult,
  Auth,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyDoOJ37O0-jUsv3qWh-NpOxu00-Xd68pqc",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "astroglobal-c82c8.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "astroglobal-c82c8",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "astroglobal-c82c8.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "148169985363",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:148169985363:web:242d9f29caf6aa7ce165a6",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-HC0Q0ZSL71",
};

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let analytics: Analytics | undefined;

if (typeof window !== "undefined" && firebaseConfig.apiKey) {
  try {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    isAnalyticsSupported()
      .then((supported) => {
        if (supported && app) {
          analytics = getAnalytics(app);
        }
      })
      .catch(() => {});
  } catch (err) {
    console.warn("Firebase initialization skipped:", err);
  }
}

export { app, auth, analytics };

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function isFirebaseFallbackError(err: any): boolean {
  const code = String(err?.code || err?.message || "");
  return (
    code.includes("auth/operation-not-allowed") ||
    code.includes("PASSWORD_LOGIN_DISABLED") ||
    code.includes("auth/configuration-not-found") ||
    code.includes("auth/unauthorized-domain") ||
    code.includes("not initialized")
  );
}

export function getFriendlyFirebaseError(err: any): string {
  const code = String(err?.code || "");
  if (code === "auth/email-already-in-use") return "An account with this email already exists. Please log in.";
  if (code === "auth/wrong-password" || code === "auth/invalid-credential") return "Invalid email or password.";
  if (code === "auth/user-not-found") return "No account found with this email. Please sign up first.";
  if (code === "auth/weak-password") return "Password must be at least 6 characters long.";
  if (code === "auth/invalid-email") return "Please enter a valid email address.";
  if (code === "auth/too-many-requests") return "Too many attempts. Please try again in a few minutes.";
  if (code === "auth/popup-closed-by-user") return "Sign-in popup was closed before completing.";
  return err?.message || "Authentication failed. Please try again.";
}

export async function signUpWithEmailFirebase(
  email: string,
  password: string,
  fullName?: string
): Promise<{ idToken: string; uid: string; email: string; displayName: string }> {
  if (!auth) {
    throw new Error("Firebase Auth is not initialized.");
  }
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (fullName && cred.user) {
    await updateProfile(cred.user, { displayName: fullName }).catch(() => null);
  }
  const idToken = await cred.user.getIdToken(true);
  return {
    idToken,
    uid: cred.user.uid,
    email: cred.user.email || email,
    displayName: fullName || cred.user.displayName || email.split("@")[0],
  };
}

export async function signInWithEmailFirebase(
  email: string,
  password: string
): Promise<{ idToken: string; uid: string; email: string; displayName: string }> {
  if (!auth) {
    throw new Error("Firebase Auth is not initialized.");
  }
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const idToken = await cred.user.getIdToken();
  return {
    idToken,
    uid: cred.user.uid,
    email: cred.user.email || email,
    displayName: cred.user.displayName || email.split("@")[0],
  };
}

/**
 * Initialize invisible or visible reCAPTCHA verifier for Phone Auth.
 */
export function setupRecaptcha(containerId: string): RecaptchaVerifier | null {
  if (!auth) return null;
  try {
    return new RecaptchaVerifier(auth, containerId, {
      size: "invisible",
      callback: () => {
        // reCAPTCHA solved
      },
      "expired-callback": () => {
        console.warn("reCAPTCHA expired, please try again.");
      },
    });
  } catch (err) {
    console.warn("reCAPTCHA setup skipped:", err);
    return null;
  }
}

/**
 * Send SMS verification code to phone number.
 */
export async function sendPhoneOtpFirebaseWeb(
  phoneNumber: string,
  appVerifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  if (!auth) {
    throw new Error('Phone verification service is not initialized.');
  }
  const formattedPhone = phoneNumber.startsWith("+") ? phoneNumber : `+91${phoneNumber.replace(/\D/g, "")}`;
  return await signInWithPhoneNumber(auth, formattedPhone, appVerifier);
}

/**
 * Sign in using Firebase Google popup provider.
 */
export async function signInWithGoogleFirebase() {
  if (!auth) {
    throw new Error('Firebase Auth is not initialized.');
  }
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  return await signInWithPopup(auth, provider);
}

export default app;
