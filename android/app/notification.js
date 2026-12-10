import { PushNotifications } from '@capacitor/push-notifications';

export function initPushNotifications() {
  // Request permission to receive push notifications
  PushNotifications.requestPermissions().then(result => {
    if (result.receive === 'granted') {
      // Register with Apple / Google to get the device token
      PushNotifications.register();
    } else {
      console.log('Push notification permission denied');
    }
  });

  // Triggered when registration is successful
  PushNotifications.addListener('registration', token => {
    console.log('Push registration success, token: ' + token.value);
    
    // TODO: Save this token to Cloud Firestore under the logged-in user's profile 
    // so your backend/other users know where to send ride requests!
  });

  // Some error during registration
  PushNotifications.addListener('registrationError', error => {
    console.error('Error on registration: ' + JSON.stringify(error));
  });

  // Show us the notification when received while the app is open (foreground)
  PushNotifications.addListener('pushNotificationReceived', notification => {
    alert('New Notification: ' + notification.title + ' - ' + notification.body);
  });

  // Triggered when the user taps on the notification
  PushNotifications.addListener('pushNotificationActionPerformed', notification => {
    console.log('Push action performed: ' + JSON.stringify(notification));
    // TODO: Redirect user to the active ride screen or trip details page
  });
}