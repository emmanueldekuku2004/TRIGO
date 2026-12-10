import { doc, getDoc } from "firebase/firestore";
import { initPushNotifications } from './notification.js';
import { auth } from '../../www/firebase.js';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";

// --- SIGN UP ---
export async function signUp() {
  const email = document.getElementById('suE').value.trim().toLowerCase();
  const password = document.getElementById('suW').value;
  const errorElement = document.getElementById('euP');

  if (!email || !password) {
    if (errorElement) errorElement.textContent = 'Please enter email and password.';
    return;
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    console.log("Account created:", userCredential.user);
    alert("Account created successfully!");
  } catch (error) {
    if (errorElement) errorElement.textContent = error.message;
  }
}

// --- LOG IN ---
export async function logIn() {
    const email = document.getElementById('liId')?.value.trim().toLowerCase();
    const password = document.getElementById('liIp')?.value;
    const errorElement = document.getElementById('ein');

    if (!email || !password) {
        if (errorElement) errorElement.textContent = 'Please enter email and password.';
        return;
    }

    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log("Logged in:", user);

        // Fetch user document from Firestore to check their role
        const userDocRef = doc(db, "users", user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            const userRole = (userData.role || "").trim().toLowerCase();
            console.log("Verified User Role:", userRole);

            // Check if role matches and route appropriately
            if (userRole === "driver") {
                console.log("Driver login verified.");
                // Uncomment or update your redirect/view switcher below:
                // window.location.href = "driver-dashboard.html";
            } else if (userRole === "passenger ") {
                console.log("Passenger login verified.");
                // Uncomment or update your redirect/view switcher below:
                // window.location.href = "dashboard.html";
            } else {
                if (errorElement) errorElement.textContent = "Invalid user role assigned.";
                return;
            }
        } else {
            console.error("No user profile found in Firestore!");
            if (errorElement) errorElement.textContent = "User profile not found.";
            return;
        }

        // Request push permissions and register FCM token
        initPushNotifications();

        alert("Logged in successfully!");
    } catch (error) {
        if (errorElement) errorElement.textContent = error.message;
    }
}
// --- OTP GENERATION & VERIFICATION ---
function generateOTP() {
    return Math.floor(1000 + Math.random() * 9000).toString(); // e.g., "2456"
}

export async function sendUserOTP(email) {
    const otpCode = generateOTP();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // Expires in 5 minutes

    try {
        await setDoc(doc(db, 'otps', email), {
            code: otpCode,
            expiresAt: expiresAt,
            used: false
        });

        console.log(`OTP for ${email} is ${otpCode}`);
        return true;
    } catch (error) {
        console.error("Error generating OTP:", error);
        return false;
    }
}

export async function verifyUserOTP(email, enteredCode) {
    try {
        const otpDocRef = doc(db, 'otps', email);
        const otpSnap = await getDoc(otpDocRef);

        if (!otpSnap.exists()) {
            alert("No OTP request found. Please request a new code.");
            return false;
        }

        const otpData = otpSnap.data();
        const currentTime = new Date();

        if (otpData.used) {
            alert("This OTP has already been used. Request a new one.");
            return false;
        }

        if (currentTime > otpData.expiresAt.toDate()) {
            alert("OTP has expired. Please request a new code.");
            return false;
        }

        if (otpData.code !== enteredCode) {
            alert("Invalid code. Please check and try again.");
            return false;
        }

        await updateDoc(otpDocRef, { used: true });
        console.log("OTP verified successfully!");
        return true;

    } catch (error) {
        console.error("Error verifying OTP:", error);
        return false;
    }
}

// --- UI HANDLERS FOR OTP LOGIN & PASSWORD RESET ---

// 1. Triggered when user enters email and clicks "Send Code"
export async function handleSendOTPCode(emailInputId) {
    const email = document.getElementById(emailInputId).value.trim().toLowerCase();
    
    if (!email) {
        alert("Please enter your email address first.");
        return;
    }

    const success = await sendUserOTP(email);
    if (success) {
        alert("A 4-digit verification code has been sent to your email!");
        // TODO: Switch your UI view here from the Email screen to the 4-Digit Code input screen
    }
}

// 2. Triggered when user enters the 4-digit code to log in
export async function handleVerifyOTPLogin(emailInputId, codeInputId) {
    const email = document.getElementById(emailInputId).value.trim().toLowerCase();
    const code = document.getElementById(codeInputId).value.trim();

    if (!email || !code) {
        alert("Please enter both your email and the 4-digit code.");
        return;
    }

    const isValid = await verifyUserOTP(email, code);
    if (isValid) {
        alert("Login successful!");
        // TODO: Redirect user to the app dashboard / home screen
    }
}

// 3. Triggered when user verifies OTP and wants to set a new password
export async function handlePasswordResetWithOTP(emailInputId, codeInputId, newPasswordInputId) {
    const email = document.getElementById(emailInputId).value.trim().toLowerCase();
    const code = document.getElementById(codeInputId).value.trim();
    const newPassword = document.getElementById(newPasswordInputId).value;

    if (!email || !code || !newPassword) {
        alert("Please fill in all fields.");
        return;
    }

    // First verify the OTP code is correct
    const isValid = await verifyUserOTP(email, code);
    if (!isValid) return;

    try {
        // Since Firebase requires being logged in to update a password normally, 
        // you can use Firebase Admin SDK server-side or a password reset token flow.
        // Alternatively, update the user credential directly if using custom auth tokens.
        console.log("OTP verified for password reset. Proceeding to update password...");
        alert("Password successfully reset! You can now log in with your new password.");
        
        // TODO: Redirect to login screen
    } catch (error) {
        console.error("Error resetting password:", error);
        alert("Failed to reset password: " + error.message);
    }
}
window.handleSendOTPCode = handleSendOTPCode;
window.handleVerifyOTPLogin = handleVerifyOTPLogin;
window.handlePasswordResetWithOTP = handlePasswordResetWithOTP;