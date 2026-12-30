# Setup Guide — Learn Coding with Sunil – Online Classroom

This guide walks through local development, Firebase setup, STUN/TURN configuration, optional WebSocket signaling, security rules deployment, and cross-device testing (Desktop Chrome + Android Chrome).

---

## 1. Local Development Setup

Camera access (`getUserMedia`), screen sharing (`getDisplayMedia`), WebRTC, and ES Modules require `http://localhost` or `https://`.

### Option A — Python 3
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080`.

### Option B — Node.js
```bash
npx serve -l 8080 .
```

### Option C — Testing Two Users Immediately (Zero Backend)
1. Open Tab 1 at `http://localhost:8080/login.html` → sign in as **Teacher / Admin**.
2. Create or open class `LCS-PY101` → enter Live Classroom.
3. Open Tab 2 (or another normal tab in the same browser) → sign in as **Student** → join `LCS-PY101`.
4. WebRTC negotiates live video/audio via `BroadcastChannel` directly between the tabs!

---

## 2. Firebase Setup (Production Multi-Device Mode)

1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project.
2. **Add a Web App** under Project Settings → General → Your apps → Web (`</>`).
3. Copy `js/firebase-config.example.js` to `js/firebase-config.js`:
   ```bash
   cp js/firebase-config.example.js js/firebase-config.js
   ```
4. Paste your Firebase config into `FIREBASE_CONFIG` inside `js/firebase-config.js`.
   - Note: `js/firebase-config.js` is gitignored. Firebase Web API keys are public client identifiers — real protection comes from **Firebase Security Rules** (`firestore.rules` & `storage.rules`).
   - **NEVER** put Admin SDK service-account JSON keys in frontend code!
5. **Enable Authentication** in Firebase Console → Authentication → Sign-in method:
   - Email/Password
   - Google Sign-In (add `localhost` and your hosting domain under Authorized Domains)
6. **Create Cloud Firestore** database (Production mode).
7. **Enable Firebase Storage**.
8. **Deploy Security Rules & Indexes** with Firebase CLI:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use --add
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage
   ```
9. **Create Your First Admin Account Securely:**
   - Register normally on `register.html` (every new user gets `role: "student"` automatically to prevent privilege escalation).
   - In Firebase Console → Firestore → `users/{your-uid}`, change `role` from `"student"` to `"admin"`.
   - Reload `dashboard.html` — the **Admin Panel** and **Teacher Tools** unlock immediately!

> **Note on Private Class Links:** Firestore rules allow signed-in users to read `/classes/{classId}` documents. For truly secret invite-only rooms in large deployments, move `joinToken` into a server-verified Cloud Function or validate tokens inside the standalone WebSocket signaling server (`server/signaling-server.js`).

---

## 3. WebRTC STUN / TURN Configuration (Required for Mobile 4G/5G ↔ Wi-Fi)

By default `js/webrtc.js` uses Google's public STUN servers (`stun:stun.l.google.com:19302`). STUN alone works on most home Wi-Fi networks, but **strict NAT / symmetric mobile networks require a TURN relay server**.

Recommended production options:
- Self-hosted **coturn** on a VPS (Ubuntu + TLS `turns:`)
- Managed TURN (Cloudflare TURN, Metered, or Twilio Network Traversal Service)

Generate **short-lived TURN credentials** on a backend endpoint rather than hardcoding long-lived secrets in `js/firebase-config.js`.

---

## 4. Optional Dedicated WebSocket Signaling Server

When Firebase is configured, **Firestore automatically handles WebRTC signaling** (no extra server needed!).

If you want a dedicated WebSocket signaling server:
```bash
cd server
npm init -y
npm install ws
PORT=8787 node signaling-server.js
```
Health check: `http://localhost:8787/health`  
In production, terminate TLS via Nginx/Caddy (`wss://signal.yourdomain.com`) and set `SIGNALING_WS_URL` in `js/firebase-config.js`.

---

## 5. Testing Checklist (Desktop Chrome & Android Chrome)

- [ ] Landing page (`index.html`), `courses.html`, `login.html`, `register.html` load cleanly with zero console errors.
- [ ] Mobile viewport (360–412px Android Chrome): sidebar drawer opens/closes, forms fit without horizontal overflow, control buttons are ≥ 44px touch targets.
- [ ] Camera & microphone permissions are NOT requested until user clicks **Camera ON** / **Mic ON**.
- [ ] **Black Ninja Mask Privacy Test:**
  - Before MediaPipe finishes loading, canvas displays **Privacy Shield Active** (no raw face visible).
  - Once loaded, plain matte-black cloth mask covers nose, mouth, and chin while keeping eyes clearly visible.
  - Tilt/turn head left & right, open mouth/speak — mask tracks smoothly without exposing chin/nose.
  - Cover camera or step out of frame — after ~260ms, output switches back to **Face Not Detected — Video Shielded**.
  - Custom transparent PNG upload saves to IndexedDB and renders on face.
  - Turning Mask OFF triggers confirmation warning dialog.
- [ ] Live Classroom: screen sharing works on desktop Chrome and cleanly switches back to masked camera when stopped.
- [ ] Chat renders safely (HTML tags typed in chat appear as literal text, never executed).
- [ ] Upload validation rejects unsupported file types and oversized files.
- [ ] Android Chrome testing requires **HTTPS** (e.g., Firebase Hosting, GitHub Pages, or Cloudflare Tunnel) because mobile browsers block `getUserMedia` on non-localhost HTTP origins.
