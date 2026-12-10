import { calculateTripFare } from './price.js';
import { auth, db, updateDriverWallet } from './firebase.js';
import { doc, getDoc, collection, addDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

// Your Paystack Live Public Key
const PAYSTACK_PUBLIC_KEY ='pk_live_1fd147b18809eed3582df8f7e59b259e2e6fd6d2';
   const PAYSTACK_KEY = PAYSTACK_PUBLIC_KEY;

// Platform Commission Rate Config (10% platform share, 90% driver share)
const COMMISSION_RATE = 0.10; 

window.processRidePayment = function(vehicleType, distanceKm, durationMins, rideId) {
    // Dynamically calculate the fare using your price.js module
    const amountInGhs = calculateTripFare(vehicleType, distanceKm, durationMins);
    console.log(`Calculated Dynamic Fare: GHS ${amountInGhs} for ${vehicleType}`);
    
    const user = firebase.auth().currentUser;

    if (!user) {
        alert("Please log in to make a payment.");
        return;
    }

    const popup = new PaystackPop();
    popup.newTransaction({
        key: PAYSTACK_PUBLIC_KEY,
        email: user.email || "trigouser@gmail.com",
        amount: Math.round(amountInGhs * 100), // Convert GHS to Pesewas
        currency: 'GHS',
        metadata: {
            rideId: rideId,
            userId: user.uid
        },
        
        onSuccess: async (transaction) => {
            console.log('Payment successful! Reference:', transaction.reference);

            try {
                // 1. Save payment transaction to Firestore (Done ONCE cleanly without duplication)
                await addDoc(collection(db, 'payments'), {
                    userId: user.uid,
                    rideId: rideId,
                    amount: amountInGhs,
                    currency: 'GHS',
                    reference: transaction.reference,
                    status: 'success',
                    createdAt: new Date()
                });

                // 2. Automatically credit the driver's 90% share to their digital wallet
                const rideRef = doc(db, 'rides', rideId);
                const rideSnap = await getDoc(rideRef);
                
                if (rideSnap.exists()) {
                    const rideData = rideSnap.data();
                    const driverId = rideData.driverId;
                    
                    if (driverId) {
                        const driverShare = amountInGhs * (1 - COMMISSION_RATE); // 90% driver earnings
                        await updateDriverWallet(
                            driverId,
                            Number(driverShare.toFixed(2)),
                            'credit',
                            rideId,
                            `90% Driver earnings for Paystack ride #${rideId}`
                        );
                    }
                }

                alert(`Payment Successful! Ref: ${transaction.reference}`);
                
                if (typeof window.startDriverSearch === 'function') {
                    window.startDriverSearch(rideId);
                }

            } catch (error) {
                console.error("Error processing payment success flow:", error);
            }
        },
    });
};

// Global function to handle cash ride completion and debit the 10% commission
window.completeCashRide = async function(rideId, driverId, fareAmount) {
    const commissionAmount = fareAmount * COMMISSION_RATE; // 10% deduction

    try {
        // Debit the 10% platform commission from the driver's digital wallet
        await updateDriverWallet(
            driverId,
            Number(commissionAmount.toFixed(2)),
            'debit',
            rideId,
            `10% Platform commission deduction for cash ride #${rideId}`
        );
        
        console.log(`Cash ride completed. Commission of GHS ${commissionAmount.toFixed(2)} debited from driver wallet.`);
        return true;
    } catch (error) {
        console.error("Failed to debit cash commission from driver wallet:", error);
        alert("Error updating driver wallet for cash commission.");
        return false;
    }
};

// Real-time listener to update driver wallet balance AND deductions view on the screen
window.listenToDriverWallet = function(driverId) {
  if (!driverId) return;
  
  const walletRef = doc(db, 'wallets', driverId);
  
  // Use onSnapshot for real-time live updates instead of a one-time getDoc
  return onSnapshot(walletRef, (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      const balance = data.balance || 0;
      const totalDeductions = data.totalDeductions || 0; // Tracks total commission deductions

      // Update Balance UI Element
      const balanceElement = document.getElementById('wallet-balance-text');
      if (balanceElement) {
        balanceElement.innerText = `GHS ${balance.toFixed(2)}`;
      }

      // Update Deductions Portion UI Element (Fulfills your requirement to show deductions in app)
      const deductionElement = document.getElementById('wallet-deductions-text');
      if (deductionElement) {
        deductionElement.innerText = `GHS ${totalDeductions.toFixed(2)}`;
      }
    }
  }, (err) => {
    console.error("Error listening to driver wallet changes:", err);
  });
};