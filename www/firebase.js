import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
const firebaseConfig = {
  apiKey: "AIzaSyD5K6glfJdUniWE1uqiaA6dy_ufJWLpVqRw",
  authDomain: "trigo-6b19e.firebaseapp.com",
  projectId: "trigo-6b19e",
  storageBucket: "trigo-6b19e.firebasestorage.app",
  messagingSenderId: "903525387364",
  appId: "1:903525387364:web:986f95be6a47bfbc5a371"
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Initialize Auth with mobile-compatible persistence
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence]
});
export const db = getFirestore(app);

import { doc, runTransaction, collection } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ... your existing firebase initialization code (db, app, etc.) ...

/**
 * Updates a driver's wallet balance after a completed trip.
 */
export async function updateDriverWallet(driverId, amount, type, rideId, description) {
    if (!driverId) return;

    const walletRef = doc(db, "wallets", driverId);

    try {
        await runTransaction(db, async (transaction) => {
            const walletDoc = await transaction.get(walletRef);
            
            let currentBalance = 0;
            let currentTotalEarned = 0;

            if (walletDoc.exists()) {
                const data = walletDoc.data();
                currentBalance = data.balance || 0;
                currentTotalEarned = data.totalEarned || 0;
            } else {
                transaction.set(walletRef, {
                    balance: 0,
                    totalEarned: 0,
                    status: "active",
                    lastUpdated: new Date()
                });
            }

            let newBalance = currentBalance;
            let newTotalEarned = currentTotalEarned;

            if (type === 'credit') {
                newBalance += amount;
                newTotalEarned += amount;
            } else if (type === 'debit') {
                newBalance -= amount;
            }

            const DEBT_LIMIT = -20.00;
            const accountStatus = newBalance < DEBT_LIMIT ? "suspended" : "active";

            transaction.set(walletRef, {
                balance: newBalance,
                totalEarned: newTotalEarned,
                status: accountStatus,
                lastUpdated: new Date()
            }, { merge: true });

            const txRef = doc(collection(db, "wallet_transactions"));
            transaction.set(txRef, {
                driverId,
                amount,
                type,
                rideId,
                description,
                createdAt: new Date()
            });
        });

        console.log(`Wallet updated for driver: ${driverId}`);
    } catch (error) {
        console.error("Failed to update driver wallet:", error);
    }
}