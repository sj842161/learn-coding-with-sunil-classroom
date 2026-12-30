/**
 * Firebase Web App Configuration Template
 *
 * SETUP INSTRUCTIONS:
 * 1. Copy this file to `js/firebase-config.js` (gitignored so you don't commit
 *    project-specific values accidentally — note that Firebase Web API keys are
 *    public client identifiers; real security comes from firestore.rules & storage.rules).
 * 2. Paste the config object from:
 *    Firebase Console -> Project Settings -> General -> Your apps -> Web app
 * 3. NEVER put Admin SDK service-account private keys or TURN secret tokens here.
 */

export const FIREBASE_CONFIG = {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

/**
 * Optional STUN/TURN configuration for WebRTC across restrictive mobile/NAT networks.
 * For production (especially Android 4G/5G ↔ Wi-Fi), deploy coturn or a managed TURN
 * service (Metered, Cloudflare TURN, Twilio NTS) and issue short-lived credentials
 * from your backend instead of hardcoding long-lived TURN secrets.
 */
export const RTC_ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    // Example TURN entry (populate via short-lived server credentials in production):
    // {
    //   urls: 'turn:turn.yourdomain.com:3478',
    //   username: 'SHORT_LIVED_USERNAME',
    //   credential: 'SHORT_LIVED_CREDENTIAL',
    // },
  ],
};

/**
 * Optional standalone WebSocket signaling server URL (server/signaling-server.js).
 * Leave empty to use Firestore signaling (when Firebase is configured) or
 * BroadcastChannel signaling (for instant same-browser local testing).
 */
export const SIGNALING_WS_URL = '';
