# Learn Coding with Sunil – Online Classroom

**Founder:** Sunil Sanjay Jadhav  
**Tagline:** Code • Learn • Grow

A responsive, privacy-first online coding classroom web application featuring real-time **WebRTC** video conferencing, screen sharing, **MediaPipe Face Landmarker** Black Ninja Mask tracking, role-based Student/Teacher/Admin dashboards, and **Firebase** Authentication, Firestore, and Storage integration.

> The original **SJ Face Mask Studio V3** tool is preserved at `studio.html`.

---

## Project Structure & File Explanations

```text
SJ-Face-Mask-Studio-V3/
├── index.html                  # Landing page (branding, Black Ninja Mask showcase, 8 courses, founder)
├── login.html                  # Accessible Login (Email/Password, Google Sign-In when Firebase live)
├── register.html               # Student Registration (strictly assigns 'student' role)
├── courses.html                # All 8 courses with search, category filters, syllabus modal & enroll
├── dashboard.html              # Unified Student, Teacher & Admin dashboard with responsive sidebar
├── classroom.html              # Live WebRTC Classroom + Pre-join Black Ninja Mask privacy lobby
├── studio.html                 # Preserved SJ Face Mask Studio V3 video/mask editor
├── css/
│   └── style.css               # Blue + Black tech design system, dark/light mode, responsive grid
├── js/
│   ├── app.js                  # Shared utilities, XSS escaping, icons, seed courses, validation, toasts
│   ├── firebase.js             # Dual-mode backend (Firebase v10 modular SDK OR Local Preview Mode)
│   ├── firebase-config.example.js  # Template for Firebase, STUN/TURN & optional WebSocket signaling
│   ├── auth.js                 # Auth guards, RBAC helpers, open-redirect-safe login/register flows
│   ├── face-mask.js            # Black Ninja Mask privacy pipeline (MediaPipe + Privacy Shield)
│   ├── webrtc.js               # WebRTC mesh engine (Firestore / WebSocket / BroadcastChannel signaling)
│   ├── dashboard.js            # Student, Teacher & Admin CRUD workflows
│   ├── classroom.js            # Pre-join lobby, masked canvas stream publishing, chat, attendance
│   ├── face-engine.js          # Existing MediaPipe FaceLandmarker wrapper (478 landmarks + blendshapes)
│   └── face-tracking.js        # Existing One-Euro adaptive filter, pose & smoothing engine
├── assets/
│   ├── masks/
│   │   ├── black-ninja-cloth.svg   # Plain matte-black cloth lower-face mask (eyes visible!)
│   │   └── ...                     # Full tactical ninja, plain black, SJ signature & studio masks
│   ├── logo/sj-logo.svg        # Hexagonal SJ brand logo
│   └── icons/favicon.svg       # SVG favicon
├── server/
│   └── signaling-server.js     # Optional standalone Node.js WebSocket signaling server (ws)
├── firestore.rules             # Production least-privilege Firestore Security Rules
├── firestore.indexes.json      # Firestore composite indexes
├── storage.rules               # Role-based + MIME/size-validated Storage Security Rules
├── firebase.json               # Firebase Hosting, Firestore & Storage CLI config
└── docs/
    └── SETUP.md                # Detailed Firebase, TURN, local & Android/Desktop testing guide
```

---

## Quick Start (Local Development)

Because the app uses ES modules (`type="module"`), `getUserMedia`, and MediaPipe WASM, serve it over `http://localhost` (not `file://`):

```bash
python3 -m http.server 8080
```
Open `http://localhost:8080` in Chrome or Edge.

### Local Preview Mode (Before Connecting Firebase)
- Works out-of-the-box with zero console errors using browser `localStorage` + `IndexedDB` (for uploaded PDFs/videos/custom masks) and `BroadcastChannel` (for real cross-tab WebRTC classroom testing on the same device).
- Demo accounts shown on `login.html` ONLY when Firebase is not configured:
  - **Teacher / Admin:** `sunil@learncodingwithsunil.local` / `Sunil@2026`
  - **Student:** `student@learncodingwithsunil.local` / `Student@2026`

### Connecting Production Firebase
See [`docs/SETUP.md`](./docs/SETUP.md) for full step-by-step instructions covering:
- Copying `js/firebase-config.example.js` → `js/firebase-config.js`
- Enabling Firebase Authentication, Firestore, and Storage
- Deploying `firestore.rules` and `storage.rules`
- Promoting the first Admin account securely
- Configuring STUN/TURN (`coturn`) and optional WebSocket signaling for cross-network Android 4G/5G ↔ Wi-Fi classes.

---

## Black Ninja Mask Privacy Architecture

1. The raw webcam stream is attached **only** to a detached offscreen `<video>` element.
2. MediaPipe Face Landmarker detects 478 landmarks + blendshapes **locally in the browser**.
3. The plain matte-black cloth Ninja Mask covers the **nose, mouth, and chin** while keeping **eyes visible**, locked to actual jaw/cheek/nose landmarks and smoothed with a One-Euro filter.
4. **Fail-Safe Shield:** If MediaPipe is loading, errored, or loses face detection (> 260ms grace), the canvas displays a dark Privacy Shield placeholder — **never** the unfiltered webcam frame.
5. Only `outputCanvas.captureStream(30)` is published to WebRTC. The original camera feed is **never recorded or uploaded**.
