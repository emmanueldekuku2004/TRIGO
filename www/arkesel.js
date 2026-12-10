// ===================================
// TRIGO SMS - Arkesel - FULL CODE
// ===================================

// 👉 STEP 1: PASTE YOUR NEW API KEY INSIDE THE QUOTES BELOW
// Keep the " " around it. Example: "M7d8bZpT..."
const ARKESEL_API_KEY = "aWJoaWlCUW1DcWhNRHhDeW1PbE8";

// 👉 STEP 2: DO NOT CHANGE ANYTHING BELOW THIS LINE
// This sends the OTP SMS
async function sendTrigoOTP(phoneNumber, code) {
  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": ARKESEL_API_KEY
      },
      body: JSON.stringify({
        sender: "TRIGO",
        message: `Your TRIGO code is ${code}. Do not share it.`,
        recipients: [phoneNumber]
      })
    });

    const data = await response.json();
    console.log("TRIGO SMS Result:", data);
    return data;
  } catch (error) {
    console.log("TRIGO SMS Error:", error);
    return null;
  }
}

// This creates a random 6-digit code and sends it
async function sendTrigoOTPNow(phoneNumber) {
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  console.log("Your TRIGO code is:", code);
  const result = await sendTrigoOTP(phoneNumber, code);
  return { code: code, result: result };
}

console.log("TRIGO SMS loaded - arkesel.js is connected ✅");