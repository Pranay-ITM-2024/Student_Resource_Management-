// Import Firebase auth functions
import { 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js';
import { auth, db } from './firebase-config.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';

// User signup function
export async function signUpUser(email, password) {
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log('User signed up successfully:', user.uid);
        return { success: true, user };
    } catch (error) {
        console.error('Signup error:', error.message);
        return { success: false, error: error.message };
    }
}

// User sign-in function
export async function signInUser(email, password) {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log('User signed in successfully:', user.uid);
        return { success: true, user };
    } catch (error) {
        console.error('Sign-in error:', error.message);
        return { success: false, error: error.message };
    }
}

// User sign-out function
export async function signOutUser() {
    try {
        await signOut(auth);
        console.log('User signed out successfully');
        return { success: true };
    } catch (error) {
        console.error('Sign-out error:', error.message);
        return { success: false, error: error.message };
    }
}

// Auth state change listener
export function initAuthStateListener() {
    onAuthStateChanged(auth, async (user) => {
        const authContainer = document.getElementById('auth-container');
        const appContainer = document.getElementById('app-container');
        
        if (user) {
            // User is signed in
            console.log('User is authenticated:', user.uid);
            authContainer.classList.add('hidden');
            appContainer.classList.remove('hidden');
            
            // Update UI with user info
            await updateUserUI(user);
            
            // Initialize the main app
            try {
                const userDoc = await getDoc(doc(db, 'users', user.uid));
                const userData = userDoc.exists() ? userDoc.data() : null;
                
                // Import and initialize app (dynamic import to avoid circular dependencies)
                const { initializeApp } = await import('./app.js');
                initializeApp(user, userData);
                
            } catch (error) {
                console.error('Error initializing app:', error);
            }
        } else {
            // User is signed out
            console.log('User is not authenticated');
            authContainer.classList.remove('hidden');
            appContainer.classList.add('hidden');
        }
    });
}

// Update UI with user information
async function updateUserUI(user) {
    const userEmailElement = document.getElementById('user-email');
    const userIdElement = document.getElementById('user-id');
    const userRoleElement = document.getElementById('user-role');
    
    if (userEmailElement) {
        userEmailElement.textContent = user.email;
    }
    if (userIdElement) {
        userIdElement.textContent = user.uid;
    }
    
    // Fetch user role from Firestore
    if (userRoleElement) {
        try {
            const userDoc = await getDoc(doc(db, 'users', user.uid));
            if (userDoc.exists()) {
                const userData = userDoc.data();
                userRoleElement.textContent = `Role: ${userData.role || 'Unknown'}`;
                userRoleElement.className = `text-xs ${userData.role === 'admin' ? 'text-red-500' : 'text-blue-500'}`;
            } else {
                userRoleElement.textContent = 'Role: No document found';
                userRoleElement.className = 'text-xs text-orange-500';
                console.warn('User document not found in Firestore. You may need to create it manually.');
            }
        } catch (error) {
            console.error('Error fetching user role:', error);
            userRoleElement.textContent = 'Role: Error loading';
            userRoleElement.className = 'text-xs text-red-500';
        }
    }
}

// Initialize auth when the module loads
document.addEventListener('DOMContentLoaded', () => {
    initAuthStateListener();
});