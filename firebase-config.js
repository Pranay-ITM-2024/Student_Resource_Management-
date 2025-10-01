// Import the functions you need from the SDKs you need
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js';
import { getAnalytics } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-analytics.js';
import { getFunctions } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-functions.js';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBU1UEI8Inj5TM_TAdxQ_Uai_qhZeW8T5Y",
  authDomain: "student-resource-managem-de7e3.firebaseapp.com",
  projectId: "student-resource-managem-de7e3",
  storageBucket: "student-resource-managem-de7e3.firebasestorage.app",
  messagingSenderId: "292508775961",
  appId: "1:292508775961:web:22f47e5d5dd38602b7dc88",
  measurementId: "G-QV71YPGS23"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const db = getFirestore(app);
export const auth = getAuth(app);
export const analytics = getAnalytics(app);
export const functions = getFunctions(app);

// Optional: Add a console log to confirm initialization
console.log('Firebase config loaded successfully');
console.log('Project ID:', firebaseConfig.projectId);