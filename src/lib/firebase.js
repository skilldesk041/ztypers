import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyC5WVfLTx8LgF0HS2bTjqN85XREVMstNjU",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "ztypers-testing.firebaseapp.com",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "ztypers-testing",
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "ztypers-testing.firebasestorage.app",
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "756104828958",
    appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:756104828958:web:4601fd8a7b5ff645dd760f",
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-GFJHYNDJHG",
};

const app = initializeApp(firebaseConfig);
const customDbId = import.meta.env.VITE_FIREBASE_DATABASE_ID;
export const db = customDbId ? getFirestore(app, customDbId) : getFirestore(app);
export const auth = getAuth(app);
export const functions = getFunctions(app, 'asia-south1');

if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
    connectFunctionsEmulator(functions, 'localhost', 5001);
}

// Initialize Analytics only in browser (not SSR)
export let analytics = null;
isSupported().then(supported => {
    if (supported) analytics = getAnalytics(app);
});

export default app;
