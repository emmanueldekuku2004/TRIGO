// price.js - Trigo Fare Calculation Module

// Define standard pricing configuration for Ghana (GHS)
const FARE_CONFIG = {
    PRAGYA: {
        baseFare: 7.00,       // GHS 7.00 flat entry fee
        ratePerKm: 2.50,      // GHS 2.50 per kilometer
        ratePerMinute: 0.30,  // GHS 0.30 per minute for traffic/duration
        minimumFare: 15.00     // Minimum GHS charge for very short trips
    },
    DELIVERY_BIKE: {
        baseFare: 10.00,       // GHS 7.00 flat entry fee
        ratePerKm: 3.00,      // GHS 3.00 per kilometer
        ratePerMinute: 0.40,  // GHS 0.40 per minute
        minimumFare: 22.00    // Minimum GHS charge
    }
};

/**
 * Calculates the total trip fare.
 * @param {string} vehicleType - 'PRAGYA' or 'DELIVERY_BIKE'
 * @param {number} distanceInKm - Distance calculated from pickup to dropoff in kilometers
 * @param {number} durationInMinutes - Estimated duration in minutes
 * @returns {number} Final rounded fare in GHS
 */
export function calculateTripFare(vehicleType = 'PRAGYA', distanceInKm = 0, durationInMinutes = 0) {
    const type = vehicleType.toUpperCase();
    const config = FARE_CONFIG[type] || FARE_CONFIG.PRAGYA;
    
    // Core Formula: Base + (Distance * Rate/KM) + (Duration * Rate/Min)
    let rawFare = config.baseFare 
        + (Number(distanceInKm) * config.ratePerKm) 
        + (Number(durationInMinutes) * config.ratePerMinute);
    
    // Enforce the minimum fare threshold so short trips remain profitable for drivers
    const finalFare = Math.max(rawFare, config.minimumFare);
    
    // Return clean currency formatting rounded to 2 decimal places
    return Math.round(finalFare * 100) / 100;
}

// Expose globally to window object for direct usage in HTML or legacy scripts if needed
window.calculateTripFare = calculateTripFare;