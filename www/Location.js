// Trigo Location & Map Service using Capacitor Plugins

let map;
let userMarker;

// Initialize Google Maps
function initMap(lat, lng) {
  const userPos = { lat, lng };
  // Reuse the main map from index.html - don't create a second Map on same div
  if (window.gmap && window.gmap instanceof google.maps.Map) { map = window.gmap; }
  else {
  map = new google.maps.Map(document.getElementById("map"), {
    center: userPos,
    zoom: 16,
    disableDefaultUI: true, // Clean look for a ride-hailing app
    zoomControl: false,
    gestureHandling: "greedy",
  });
  }

  // Drop a custom marker for the user
  userMarker = new google.maps.Marker({
    position: userPos,
    map: map,
    title: "Your Location",
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      scale: 9,
      fillColor: "#2d6a45", // Trigo green theme
      fillOpacity: 1,
      strokeColor: "#ffffff",
      strokeWeight: 2,
    },
  });
}

// --- Assigned Driver Tracking ---
let assignedDriverMarker = null;
let assignedRouteLine = null;
let trackUnsub = null;

function startTrack(ride){
  stopTrack();
  const driverId = ride && ride.driverId;
  if(!driverId || !window.db) return;
  trackUnsub = db.collection('drivers').doc(driverId).onSnapshot(s=>{
    if(!s.exists) return;
    const d = s.data();
    const lat = d.lat ?? d.location?.lat ?? d.location?.latitude ?? d.latLng?.lat;
    const lng = d.lng ?? d.location?.lng ?? d.location?.longitude ?? d.latLng?.lng;
    if(lat==null || lng==null || !window.map) return;
    const pos = {lat: Number(lat), lng: Number(lng)};
    if(!assignedDriverMarker){
      assignedDriverMarker = new google.maps.Marker({
        position: pos, map: map, title: 'Your Driver',
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: '#000000', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 }
      });
    } else assignedDriverMarker.setPosition(pos);
    // Route line: driver -> pickup
    const pickup = ride.pickup && ride.pickup.lat ? {lat: ride.pickup.lat, lng: ride.pickup.lng} : null;
    if(pickup){
      if(!assignedRouteLine){
        assignedRouteLine = new google.maps.Polyline({ path: [pos, pickup], geodesic: true, strokeColor: '#2d6a45', strokeOpacity: 1, strokeWeight: 4, map: map });
      } else assignedRouteLine.setPath([pos, pickup]);
      // ETA: distance / 30 km/h
      const R = 6371, dLat = (pickup.lat-pos.lat)*Math.PI/180, dLng = (pickup.lng-pos.lng)*Math.PI/180;
      const a = Math.sin(dLat/2)**2 + Math.cos(pos.lat*Math.PI/180)*Math.cos(pickup.lat*Math.PI/180)*Math.sin(dLng/2)**2;
      const km = 2*R*Math.asin(Math.sqrt(a));
      const mins = Math.max(1, Math.round(km/30*60));
      const el = document.getElementById('bT');
      if(el) el.textContent = 'Your driver is on the way • ' + km.toFixed(1) + ' km • ~' + mins + ' min';
    }
  });
}

function stopTrack(){
  if(trackUnsub){ trackUnsub(); trackUnsub = null; }
  if(assignedDriverMarker){ assignedDriverMarker.setMap(null); assignedDriverMarker = null; }
  if(assignedRouteLine){ assignedRouteLine.setMap(null); assignedRouteLine = null; }
}

// Fetch user location via Capacitor and render map
async function initUserLocation() {
  try {
    let lat = 5.6037; // Default Accra fallback latitude
    let lng = -0.1870; // Default Accra fallback longitude

    // Check if Capacitor and the Geolocation plugin are available
    if (window.Capacitor && window.Capacitor.Plugins.Geolocation) {
      const Geolocation = window.Capacitor.Plugins.Geolocation;
      
      // Request permission from the user's phone
      const permissionStatus = await Geolocation.requestPermissions();
      if (permissionStatus.location === 'granted') {
        const coordinates = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        });

        lat = coordinates.coords.latitude;
        lng = coordinates.coords.longitude;
        console.log(`Trigo GPS Connected -> Lat: ${lat}, Lng: ${lng}`);
      } else {
        alert('Location permission is required for accurate Trigo pickup. Using default location.');
      }
    } else {
      console.warn("Capacitor Geolocation plugin not found. Running in fallback mode.");
    }

    // Initialize the map with whatever coordinates we secured (GPS or fallback)
    initMap(lat, lng);

  } catch (error) {
    console.error('Error getting location:', error);
    // Fallback map render if GPS fails
    initMap(5.6037, -0.1870);
  }
}

// Automatically trigger map and location check when the page loads
window.addEventListener('DOMContentLoaded', () => {
  initUserLocation();
});