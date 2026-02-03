'use client';

import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, collection, addDoc, getDocs, query, serverTimestamp } from 'firebase/firestore';

// Firebase configuration from environment variables
const getFirebaseConfig = () => {
  if (typeof window === 'undefined') return {};

  // Try to get config from global variable or environment
  if (typeof window.__firebase_config !== 'undefined') {
    try {
      return JSON.parse(window.__firebase_config);
    } catch {
      return {};
    }
  }

  // Fallback to environment variables
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  };
};

// Get sanitized app ID
export const getAppId = () => {
  if (typeof window === 'undefined') return 'default-app-id';

  const rawAppId = typeof window.__app_id !== 'undefined' && window.__app_id
    ? window.__app_id
    : 'default-app-id';

  return rawAppId.replace(/\//g, '_').replace(/\\/g, '_');
};

// Initialize Firebase
let app = null;
let auth = null;
let db = null;

export const initializeFirebase = () => {
  if (typeof window === 'undefined') return { app: null, auth: null, db: null };

  if (!app) {
    const config = getFirebaseConfig();
    if (Object.keys(config).length > 0 && config.apiKey) {
      try {
        app = initializeApp(config);
        auth = getAuth(app);
        db = getFirestore(app);
      } catch (error) {
        console.error('Firebase initialization error:', error);
      }
    }
  }

  return { app, auth, db };
};

export const initAuth = async (auth) => {
  if (!auth) return null;

  try {
    if (typeof window !== 'undefined' && typeof window.__initial_auth_token !== 'undefined' && window.__initial_auth_token) {
      await signInWithCustomToken(auth, window.__initial_auth_token);
    } else {
      await signInAnonymously(auth);
    }
  } catch (err) {
    try {
      await signInAnonymously(auth);
    } catch (e) {
      console.error('Auth error:', e);
    }
  }
};

export const saveApplication = async (db, appId, formData, userId) => {
  if (!db || !userId) {
    throw new Error('Brak autoryzacji lub połączenia z bazą danych.');
  }

  const driveId = `PUP_${formData.lastName}_${formData.id}`;

  // Remove undefined values
  const cleanData = JSON.parse(JSON.stringify({
    ...formData,
    driveLink: `https://drive.google.com/drive/folders/${driveId}?usp=sharing`,
    userId: userId,
    createdAt: serverTimestamp()
  }));

  await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'applications'), cleanData);

  return {
    driveId,
    cleanData
  };
};

export const fetchApplications = async (db, appId) => {
  if (!db) return [];

  try {
    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'applications'));
    const snap = await getDocs(q);
    const data = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
    data.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return data;
  } catch (e) {
    console.error('Error fetching applications:', e);
    return [];
  }
};

export { onAuthStateChanged };
