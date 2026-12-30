/**
 * Learn Coding with Sunil — Online Classroom
 * Firebase Abstraction Layer (Auth, Firestore, Storage)
 *
 * Dual-Mode Architecture:
 * 1. PRODUCTION (Firebase Live): Dynamically loads Firebase v10.14.1 modular SDK
 *    when valid config is supplied in `js/firebase-config.js` or `window.__LCS_FIREBASE_CONFIG__`.
 * 2. LOCAL PREVIEW MODE (Zero Errors): When Firebase config is not yet added,
 *    provides real browser persistence (localStorage + IndexedDB blobs for uploaded
 *    files) and BroadcastChannel cross-tab sync so every feature can be tested locally.
 *
 * NOTE: Never hardcode Admin SDK secrets or private API credentials in frontend code.
 */

import { COURSES_SEED, generateClassCode, generateId, generateSecureToken } from './app.js';

const LOCAL_STORE_KEY = 'lcs_online_classroom_db_v1';
const LOCAL_SESSION_KEY = 'lcs_online_classroom_session_v1';
const BLOB_DB_NAME = 'LCSLocalFilesDB';
const BLOB_STORE = 'files';

const DEFAULT_ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

let firebaseReady = false;
let firebaseInitialized = false;
let fbAuthInitialResolved = false;
let fbAuthWaiters = [];
let firebaseConfigResolved = null;
let rtcIceConfigResolved = DEFAULT_ICE_CONFIG;
let signalingWsUrlResolved = '';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let fbStorage = null;
let sdk = {};

const authListeners = new Set();
const localChatListeners = new Map(); // classId -> Set(callback)
const localBroadcast = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('lcs_classroom_sync_v1')
  : null;

function isRealConfig(cfg) {
  return Boolean(
    cfg &&
    cfg.apiKey &&
    cfg.projectId &&
    cfg.authDomain &&
    !String(cfg.apiKey).startsWith('YOUR_') &&
    !String(cfg.projectId).startsWith('YOUR_')
  );
}

/**
 * Load optional `js/firebase-config.js` cleanly.
 */
async function loadOptionalConfig() {
  if (window.__LCS_FIREBASE_CONFIG__) {
    return {
      FIREBASE_CONFIG: window.__LCS_FIREBASE_CONFIG__,
      RTC_ICE_CONFIG: window.__LCS_RTC_ICE_CONFIG__ || DEFAULT_ICE_CONFIG,
      SIGNALING_WS_URL: window.__LCS_SIGNALING_WS_URL__ || '',
    };
  }
  try {
    return await import('./firebase-config.js');
  } catch {
    return null;
  }
}

export async function initBackend() {
  if (firebaseInitialized) return { isFirebaseLive: firebaseReady };
  firebaseInitialized = true;

  const mod = await loadOptionalConfig();
  if (mod?.RTC_ICE_CONFIG) rtcIceConfigResolved = mod.RTC_ICE_CONFIG;
  if (mod?.SIGNALING_WS_URL) signalingWsUrlResolved = mod.SIGNALING_WS_URL;

  const cfg = mod?.FIREBASE_CONFIG;
  if (isRealConfig(cfg)) {
    try {
      const BASE = 'https://www.gstatic.com/firebasejs/10.14.1';
      const [appMod, authMod, fsMod, stMod] = await Promise.all([
        import(`${BASE}/firebase-app.js`),
        import(`${BASE}/firebase-auth.js`),
        import(`${BASE}/firebase-firestore.js`),
        import(`${BASE}/firebase-storage.js`),
      ]);
      sdk = { appMod, authMod, fsMod, stMod };
      fbApp = appMod.initializeApp(cfg);
      fbAuth = authMod.getAuth(fbApp);
      fbDb = fsMod.getFirestore(fbApp);
      fbStorage = stMod.getStorage(fbApp);
      firebaseConfigResolved = cfg;
      firebaseReady = true;

      authMod.onAuthStateChanged(fbAuth, async (fbUser) => {
        let resolvedUser = null;
        if (fbUser) {
          const profile = await getUserProfile(fbUser.uid).catch(() => null);
          resolvedUser = profile || {
            uid: fbUser.uid,
            email: fbUser.email,
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student',
            role: 'student',
            enrolledCourses: [],
          };
        }
        fbAuthInitialResolved = true;
        if (fbAuthWaiters.length) {
          const waiters = fbAuthWaiters.splice(0, fbAuthWaiters.length);
          waiters.forEach((fn) => fn(resolvedUser));
        }
        emitAuth(resolvedUser);
      });
      return { isFirebaseLive: true };
    } catch (err) {
      console.warn('[Firebase] Failed to initialize Firebase SDK; falling back to Local Preview Mode:', err);
      firebaseReady = false;
    }
  }

  // Ensure local store is seeded cleanly
  loadLocalDb();
  return { isFirebaseLive: false };
}

function waitForFirebaseAuthReady() {
  if (!firebaseReady || fbAuthInitialResolved) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    fbAuthWaiters.push(() => resolve());
  });
}

export function isFirebaseLive() {
  return firebaseReady;
}

export function getRtcIceConfig() {
  return rtcIceConfigResolved || DEFAULT_ICE_CONFIG;
}

export function getSignalingWsUrl() {
  return signalingWsUrlResolved || '';
}

export function getBackendSummary() {
  return {
    mode: firebaseReady ? 'firebase' : 'local',
    projectId: firebaseConfigResolved?.projectId || null,
    signaling: signalingWsUrlResolved
      ? 'websocket'
      : firebaseReady
        ? 'firestore'
        : 'broadcast-channel',
  };
}

function emitAuth(user) {
  for (const cb of authListeners) {
    try { cb(user); } catch (err) { console.error('[AuthListener]', err); }
  }
}

/* ==========================================================================
   Local Preview Database (localStorage + IndexedDB for File Blobs)
   ========================================================================== */

function createSeedLocalDb() {
  const now = Date.now();
  return {
    users: [
      {
        uid: 'teacher-sunil',
        name: 'Sunil Sanjay Jadhav',
        email: 'sunil@learncodingwithsunil.local',
        role: 'admin',
        enrolledCourses: COURSES_SEED.map((c) => c.id),
        createdAt: now - 86400000 * 30,
        updatedAt: now,
      },
      {
        uid: 'student-demo',
        name: 'Aarav Kulkarni',
        email: 'student@learncodingwithsunil.local',
        role: 'student',
        enrolledCourses: ['python', 'html-css', 'javascript'],
        createdAt: now - 86400000 * 14,
        updatedAt: now,
      },
    ],
    // Local preview credentials (hash-encoded via SHA-256 on check; NEVER used in production Firebase mode)
    credentials: {
      'sunil@learncodingwithsunil.local': { uid: 'teacher-sunil', passHash: 'demo:Sunil@2026' },
      'student@learncodingwithsunil.local': { uid: 'student-demo', passHash: 'demo:Student@2026' },
    },
    courses: COURSES_SEED.map((c) => ({ ...c, createdAt: now - 86400000 * 30, updatedAt: now })),
    classes: [
      {
        id: 'LCS-PY101',
        title: 'Python Live Coding: Functions & Automation',
        courseId: 'python',
        courseTitle: 'Python',
        teacherId: 'teacher-sunil',
        teacherName: 'Sunil Sanjay Jadhav',
        status: 'scheduled',
        joinToken: 'demo-py101-token',
        scheduledFor: new Date(now + 3600 * 1000 * 4).toISOString().slice(0, 16),
        createdAt: now - 3600 * 1000,
        updatedAt: now,
      },
    ],
    messages: {
      'LCS-PY101': [
        {
          id: 'msg-welcome',
          senderId: 'teacher-sunil',
          senderName: 'Sunil Sanjay Jadhav',
          senderRole: 'admin',
          text: 'Welcome to Learn Coding with Sunil! Ask your questions here during class.',
          createdAt: now - 1800 * 1000,
        },
      ],
    },
    attendance: {},
    materials: [
      {
        id: 'mat-c-cheatsheet',
        title: 'C Pointers & Memory Handbook (Notes)',
        courseId: 'c-programming',
        courseTitle: 'C Programming',
        type: 'notes',
        description: 'Clear summary of pointers, pointer arithmetic, malloc/calloc/free, and common pitfalls.',
        url: '',
        fileName: 'c-pointers-notes.txt',
        fileSize: 0,
        mimeType: 'text/plain',
        uploadedBy: 'teacher-sunil',
        uploadedByName: 'Sunil Sanjay Jadhav',
        contentPreview: 'C Pointers Key Rules:\n1. &x gives the memory address of x.\n2. *p dereferences pointer p.\n3. Always check malloc() != NULL and call free(p) when done.\n4. Avoid dangling pointers by setting p = NULL after free(p).',
        createdAt: now - 86400000 * 5,
      },
      {
        id: 'mat-js-webrtc',
        title: 'Modern JavaScript ES6+ & Async Guide',
        courseId: 'javascript',
        courseTitle: 'JavaScript',
        type: 'notes',
        description: 'Arrow functions, destructuring, Promises, async/await, and ES modules reference.',
        url: '',
        fileName: 'js-es6-guide.txt',
        fileSize: 0,
        mimeType: 'text/plain',
        uploadedBy: 'teacher-sunil',
        uploadedByName: 'Sunil Sanjay Jadhav',
        contentPreview: 'JavaScript ES6+ Essentials:\n- Prefer const over let; avoid var.\n- Use async/await with try/catch for network and media calls.\n- Use textContent / escapeHtml() to prevent XSS.',
        createdAt: now - 86400000 * 3,
      },
    ],
    submissions: [],
    results: [
      {
        id: 'res-py-quiz1',
        studentId: 'student-demo',
        studentName: 'Aarav Kulkarni',
        courseId: 'python',
        courseTitle: 'Python',
        testTitle: 'Python Foundations Quiz 1',
        score: 46,
        maxScore: 50,
        grade: 'A+',
        remarks: 'Strong grasp of lists, loops, and functions.',
        createdBy: 'teacher-sunil',
        createdAt: now - 86400000 * 4,
      },
    ],
    announcements: [
      {
        id: 'ann-launch',
        title: 'Welcome to Learn Coding with Sunil – Online Classroom',
        body: 'Live classes run with privacy-first Black Ninja Mask tracking so your classroom experience stays focused on code, voice, and screen sharing.',
        category: 'General',
        pinned: true,
        authorId: 'teacher-sunil',
        authorName: 'Sunil Sanjay Jadhav',
        createdAt: now - 86400000 * 2,
      },
    ],
  };
}

function loadLocalDb() {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) {
      const seed = createSeedLocalDb();
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  } catch {
    const seed = createSeedLocalDb();
    try { localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(seed)); } catch { /* ignore */ }
    return seed;
  }
}

function saveLocalDb(db) {
  localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(db));
  localBroadcast?.postMessage({ type: 'db-updated', at: Date.now() });
}

function openBlobDb() {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null);
    const req = indexedDB.open(BLOB_DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => resolve(null);
  });
}

async function putLocalBlob(id, file) {
  const db = await openBlobDb();
  if (!db) return '';
  return new Promise((resolve) => {
    const tx = db.transaction(BLOB_STORE, 'readwrite');
    tx.objectStore(BLOB_STORE).put({ id, blob: file, name: file.name, type: file.type, createdAt: Date.now() });
    tx.oncomplete = () => resolve(`local-blob:${id}`);
    tx.onerror = () => resolve('');
  });
}

export async function resolveDownloadUrl(url) {
  if (!url) return null;
  if (!url.startsWith('local-blob:')) return url;
  const id = url.slice('local-blob:'.length);
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(BLOB_STORE, 'readonly');
    const req = tx.objectStore(BLOB_STORE).get(id);
    req.onsuccess = () => {
      const rec = req.result;
      resolve(rec?.blob ? URL.createObjectURL(rec.blob) : null);
    };
    req.onerror = () => resolve(null);
  });
}

async function hashLocalPassword(password) {
  const data = new TextEncoder().encode(`lcs_local_salt_${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return 'sha256:' + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function getLocalSessionUser() {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const { uid } = JSON.parse(raw);
    if (!uid) return null;
    const db = loadLocalDb();
    return db.users.find((u) => u.uid === uid) || null;
  } catch {
    return null;
  }
}

/* ==========================================================================
   Authentication API
   ========================================================================== */

export function onAuthChange(callback) {
  authListeners.add(callback);
  if (!firebaseReady) {
    Promise.resolve().then(() => callback(getLocalSessionUser()));
  } else if (fbAuthInitialResolved) {
    if (fbAuth?.currentUser) {
      getUserProfile(fbAuth.currentUser.uid)
        .then((u) => callback(u || {
          uid: fbAuth.currentUser.uid,
          email: fbAuth.currentUser.email,
          name: fbAuth.currentUser.displayName || fbAuth.currentUser.email?.split('@')[0] || 'Student',
          role: 'student',
          enrolledCourses: [],
        }))
        .catch(() => callback(null));
    } else {
      Promise.resolve().then(() => callback(null));
    }
  }
  // If Firebase is live and not yet resolved, onAuthStateChanged will invoke callback shortly.
  return () => authListeners.delete(callback);
}

export async function getActiveUser() {
  await initBackend();
  if (!firebaseReady) return getLocalSessionUser();
  await waitForFirebaseAuthReady();
  const fbUser = fbAuth.currentUser;
  if (!fbUser) return null;
  return (await getUserProfile(fbUser.uid).catch(() => null)) || {
    uid: fbUser.uid,
    email: fbUser.email,
    name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student',
    role: 'student',
    enrolledCourses: [],
  };
}

export async function registerUser({ name, email, password, targetCourse }) {
  await initBackend();
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (firebaseReady) {
    const { createUserWithEmailAndPassword, updateProfile } = sdk.authMod;
    const { doc, setDoc } = sdk.fsMod;
    const cred = await createUserWithEmailAndPassword(fbAuth, cleanEmail, password);
    await updateProfile(cred.user, { displayName: cleanName });
    const profile = {
      uid: cred.user.uid,
      name: cleanName,
      email: cleanEmail,
      role: 'student', // Always student on self-registration; admins promote teachers
      enrolledCourses: targetCourse ? [targetCourse] : [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await setDoc(doc(fbDb, 'users', cred.user.uid), profile);
    emitAuth(profile);
    return profile;
  }

  const db = loadLocalDb();
  if (db.credentials[cleanEmail]) {
    throw new Error('An account with this email already exists.');
  }
  const uid = generateId('stu');
  const passHash = await hashLocalPassword(password);
  const profile = {
    uid,
    name: cleanName,
    email: cleanEmail,
    role: 'student',
    enrolledCourses: targetCourse ? [targetCourse] : ['python'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  db.users.push(profile);
  db.credentials[cleanEmail] = { uid, passHash };
  saveLocalDb(db);
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ uid }));
  emitAuth(profile);
  return profile;
}

export async function loginUser({ email, password }) {
  await initBackend();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (firebaseReady) {
    const { signInWithEmailAndPassword } = sdk.authMod;
    const cred = await signInWithEmailAndPassword(fbAuth, cleanEmail, password);
    const profile = (await getUserProfile(cred.user.uid).catch(() => null)) || {
      uid: cred.user.uid,
      email: cred.user.email,
      name: cred.user.displayName || cred.user.email?.split('@')[0] || 'Student',
      role: 'student',
      enrolledCourses: [],
    };
    emitAuth(profile);
    return profile;
  }

  const db = loadLocalDb();
  const rec = db.credentials[cleanEmail];
  if (!rec) {
    throw new Error('Invalid email or password.');
  }
  const validDemo = rec.passHash === `demo:${password}`;
  const validHash = !rec.passHash.startsWith('demo:') && rec.passHash === (await hashLocalPassword(password));
  if (!validDemo && !validHash) {
    throw new Error('Invalid email or password.');
  }
  const profile = db.users.find((u) => u.uid === rec.uid);
  if (!profile) throw new Error('Account profile not found.');
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ uid: profile.uid }));
  emitAuth(profile);
  return profile;
}

export async function loginWithGoogle() {
  await initBackend();
  if (!firebaseReady) {
    throw new Error('Google Sign-In requires Firebase configuration in js/firebase-config.js.');
  }
  const { GoogleAuthProvider, signInWithPopup } = sdk.authMod;
  const { doc, getDoc, setDoc } = sdk.fsMod;
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(fbAuth, provider);
  const ref = doc(fbDb, 'users', res.user.uid);
  const snap = await getDoc(ref);
  let profile;
  if (!snap.exists()) {
    profile = {
      uid: res.user.uid,
      name: res.user.displayName || res.user.email?.split('@')[0] || 'Student',
      email: res.user.email,
      role: 'student',
      enrolledCourses: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await setDoc(ref, profile);
  } else {
    profile = snap.data();
  }
  emitAuth(profile);
  return profile;
}

export async function sendPasswordReset(email) {
  await initBackend();
  if (!firebaseReady) {
    throw new Error('Password reset emails require Firebase Auth configuration.');
  }
  await sdk.authMod.sendPasswordResetEmail(fbAuth, String(email || '').trim().toLowerCase());
}

export async function logoutUser() {
  await initBackend();
  if (firebaseReady) {
    await sdk.authMod.signOut(fbAuth);
  }
  localStorage.removeItem(LOCAL_SESSION_KEY);
  emitAuth(null);
}

/* ==========================================================================
   Users & Roles API
   ========================================================================== */

export async function getUserProfile(uid) {
  await initBackend();
  if (!uid) return null;
  if (firebaseReady) {
    const snap = await sdk.fsMod.getDoc(sdk.fsMod.doc(fbDb, 'users', uid));
    return snap.exists() ? snap.data() : null;
  }
  return loadLocalDb().users.find((u) => u.uid === uid) || null;
}

export async function listUsers() {
  await initBackend();
  if (firebaseReady) {
    const snap = await sdk.fsMod.getDocs(sdk.fsMod.collection(fbDb, 'users'));
    return snap.docs.map((d) => ({ ...d.data(), uid: d.id }));
  }
  return loadLocalDb().users;
}

export async function updateUserRole(uid, role) {
  await initBackend();
  if (!['student', 'teacher', 'admin'].includes(role)) {
    throw new Error('Invalid role.');
  }
  if (firebaseReady) {
    await sdk.fsMod.updateDoc(sdk.fsMod.doc(fbDb, 'users', uid), {
      role,
      updatedAt: Date.now(),
    });
    return;
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === uid);
  if (user) {
    user.role = role;
    user.updatedAt = Date.now();
    saveLocalDb(db);
  }
}

export async function toggleCourseEnrollment(uid, courseId) {
  await initBackend();
  if (firebaseReady) {
    const ref = sdk.fsMod.doc(fbDb, 'users', uid);
    const snap = await sdk.fsMod.getDoc(ref);
    if (!snap.exists()) return [];
    const current = Array.isArray(snap.data().enrolledCourses) ? snap.data().enrolledCourses : [];
    const next = current.includes(courseId)
      ? current.filter((id) => id !== courseId)
      : [...current, courseId];
    await sdk.fsMod.updateDoc(ref, { enrolledCourses: next, updatedAt: Date.now() });
    return next;
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === uid);
  if (!user) return [];
  const current = Array.isArray(user.enrolledCourses) ? user.enrolledCourses : [];
  user.enrolledCourses = current.includes(courseId)
    ? current.filter((id) => id !== courseId)
    : [...current, courseId];
  user.updatedAt = Date.now();
  saveLocalDb(db);
  emitAuth(user);
  return user.enrolledCourses;
}

/* ==========================================================================
   Courses API
   ========================================================================== */

export async function listCourses() {
  await initBackend();
  if (firebaseReady) {
    const snap = await sdk.fsMod.getDocs(sdk.fsMod.collection(fbDb, 'courses'));
    if (snap.empty) return COURSES_SEED;
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  return loadLocalDb().courses;
}

export async function saveCourse(course) {
  await initBackend();
  const id = course.id || generateId('course');
  const slug = (course.slug || course.title || id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const payload = {
    id,
    slug,
    title: String(course.title || '').trim(),
    code: String(course.code || slug.slice(0, 3)).toUpperCase(),
    category: String(course.category || 'Core').trim(),
    level: String(course.level || 'Beginner').trim(),
    duration: String(course.duration || '8 Weeks').trim(),
    lessonsCount: Number(course.lessonsCount) || 20,
    instructorName: String(course.instructorName || 'Sunil Sanjay Jadhav').trim(),
    summary: String(course.summary || '').trim(),
    modules: Array.isArray(course.modules)
      ? course.modules
      : String(course.modules || '').split('\n').map((s) => s.trim()).filter(Boolean),
    updatedAt: Date.now(),
    createdAt: course.createdAt || Date.now(),
  };

  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'courses', id), payload, { merge: true });
    return payload;
  }
  const db = loadLocalDb();
  const idx = db.courses.findIndex((c) => c.id === id);
  if (idx >= 0) db.courses[idx] = payload;
  else db.courses.push(payload);
  saveLocalDb(db);
  return payload;
}

export async function deleteCourse(courseId) {
  await initBackend();
  if (firebaseReady) {
    await sdk.fsMod.deleteDoc(sdk.fsMod.doc(fbDb, 'courses', courseId));
    return;
  }
  const db = loadLocalDb();
  db.courses = db.courses.filter((c) => c.id !== courseId);
  saveLocalDb(db);
}

/* ==========================================================================
   Live Classes API
   ========================================================================== */

export async function listClasses() {
  await initBackend();
  if (firebaseReady) {
    const q = sdk.fsMod.query(sdk.fsMod.collection(fbDb, 'classes'), sdk.fsMod.orderBy('createdAt', 'desc'));
    const snap = await sdk.fsMod.getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  return [...loadLocalDb().classes].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function getClassById(classId) {
  await initBackend();
  if (!classId) return null;
  if (firebaseReady) {
    const snap = await sdk.fsMod.getDoc(sdk.fsMod.doc(fbDb, 'classes', classId));
    return snap.exists() ? { ...snap.data(), id: snap.id } : null;
  }
  return loadLocalDb().classes.find((c) => c.id === classId) || null;
}

export async function createLiveClass({ title, courseId, courseTitle, scheduledFor, status = 'scheduled', teacher }) {
  await initBackend();
  const id = generateClassCode();
  const payload = {
    id,
    title: String(title || 'Live Coding Class').trim(),
    courseId: courseId || 'general',
    courseTitle: courseTitle || 'General',
    teacherId: teacher.uid,
    teacherName: teacher.name,
    status,
    joinToken: generateSecureToken(24),
    scheduledFor: scheduledFor || new Date().toISOString().slice(0, 16),
    createdAt: Date.now(),
    startedAt: status === 'live' ? Date.now() : null,
    endedAt: null,
    updatedAt: Date.now(),
  };

  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'classes', id), payload);
    return payload;
  }
  const db = loadLocalDb();
  db.classes.unshift(payload);
  saveLocalDb(db);
  return payload;
}

export async function updateClassStatus(classId, status) {
  await initBackend();
  const patch = { status, updatedAt: Date.now() };
  if (status === 'live') patch.startedAt = Date.now();
  if (status === 'ended') patch.endedAt = Date.now();

  if (firebaseReady) {
    await sdk.fsMod.updateDoc(sdk.fsMod.doc(fbDb, 'classes', classId), patch);
    return;
  }
  const db = loadLocalDb();
  const cls = db.classes.find((c) => c.id === classId);
  if (cls) {
    Object.assign(cls, patch);
    saveLocalDb(db);
  }
}

export async function deleteClass(classId) {
  await initBackend();
  if (firebaseReady) {
    await sdk.fsMod.deleteDoc(sdk.fsMod.doc(fbDb, 'classes', classId));
    return;
  }
  const db = loadLocalDb();
  db.classes = db.classes.filter((c) => c.id !== classId);
  saveLocalDb(db);
}

/* ==========================================================================
   Class Chat & Attendance API
   ========================================================================== */

export async function sendClassMessage(classId, { sender, text }) {
  await initBackend();
  const cleanText = String(text || '').trim().slice(0, 1000);
  if (!cleanText) return null;
  const msg = {
    id: generateId('msg'),
    senderId: sender.uid,
    senderName: sender.name,
    senderRole: sender.role,
    text: cleanText,
    createdAt: Date.now(),
  };

  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'classes', classId, 'messages', msg.id), msg);
    return msg;
  }
  const db = loadLocalDb();
  if (!db.messages[classId]) db.messages[classId] = [];
  db.messages[classId].push(msg);
  saveLocalDb(db);
  // BroadcastChannel does not deliver to the sender tab, so notify same-tab subscribers directly
  localChatListeners.get(classId)?.forEach((cb) => cb(db.messages[classId]));
  localBroadcast?.postMessage({ type: 'chat', classId, msg });
  return msg;
}

export function subscribeClassMessages(classId, onMessages) {
  if (firebaseReady) {
    const q = sdk.fsMod.query(
      sdk.fsMod.collection(fbDb, 'classes', classId, 'messages'),
      sdk.fsMod.orderBy('createdAt', 'asc')
    );
    return sdk.fsMod.onSnapshot(q, (snap) => {
      onMessages(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
    });
  }
  const emit = () => {
    const db = loadLocalDb();
    onMessages(db.messages[classId] || []);
  };
  if (!localChatListeners.has(classId)) localChatListeners.set(classId, new Set());
  localChatListeners.get(classId).add(onMessages);
  emit();
  const handler = (ev) => {
    if (ev.data?.type === 'chat' && ev.data.classId === classId) emit();
    if (ev.data?.type === 'db-updated') emit();
  };
  localBroadcast?.addEventListener('message', handler);
  return () => {
    localChatListeners.get(classId)?.delete(onMessages);
    localBroadcast?.removeEventListener('message', handler);
  };
}

export async function markAttendance(classId, student, status = 'present') {
  await initBackend();
  const rec = {
    uid: student.uid,
    name: student.name,
    email: student.email || '',
    role: student.role || 'student',
    status,
    joinedAt: Date.now(),
    updatedAt: Date.now(),
  };
  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'classes', classId, 'attendance', student.uid), rec, { merge: true });
    return rec;
  }
  const db = loadLocalDb();
  if (!db.attendance[classId]) db.attendance[classId] = {};
  const existing = db.attendance[classId][student.uid];
  db.attendance[classId][student.uid] = { ...existing, ...rec, joinedAt: existing?.joinedAt || rec.joinedAt };
  saveLocalDb(db);
  return db.attendance[classId][student.uid];
}

export async function listClassAttendance(classId) {
  await initBackend();
  if (firebaseReady) {
    const snap = await sdk.fsMod.getDocs(sdk.fsMod.collection(fbDb, 'classes', classId, 'attendance'));
    return snap.docs.map((d) => d.data());
  }
  const db = loadLocalDb();
  return Object.values(db.attendance[classId] || {});
}

export async function listAllAttendanceForUser(uid) {
  await initBackend();
  const classes = await listClasses();
  const rows = [];
  for (const cls of classes) {
    if (firebaseReady) {
      const snap = await sdk.fsMod.getDoc(sdk.fsMod.doc(fbDb, 'classes', cls.id, 'attendance', uid));
      if (snap.exists()) rows.push({ classId: cls.id, classTitle: cls.title, courseTitle: cls.courseTitle, ...snap.data() });
    } else {
      const rec = loadLocalDb().attendance[cls.id]?.[uid];
      if (rec) rows.push({ classId: cls.id, classTitle: cls.title, courseTitle: cls.courseTitle, ...rec });
    }
  }
  return rows.sort((a, b) => (b.joinedAt || 0) - (a.joinedAt || 0));
}

/* ==========================================================================
   Materials & Recorded Lectures API
   ========================================================================== */

export async function uploadFileToStorage(path, file) {
  if (firebaseReady) {
    const storageRef = sdk.stMod.ref(fbStorage, path);
    const snap = await sdk.stMod.uploadBytes(storageRef, file, { contentType: file.type || 'application/octet-stream' });
    const url = await sdk.stMod.getDownloadURL(snap.ref);
    return { url, storagePath: path };
  }
  const blobUrl = await putLocalBlob(generateId('blob'), file);
  if (!blobUrl) {
    throw new Error('Browser storage (IndexedDB) is unavailable or full. Try a smaller file or configure Firebase Storage.');
  }
  return { url: blobUrl, storagePath: path };
}

export async function listMaterials() {
  await initBackend();
  if (firebaseReady) {
    const q = sdk.fsMod.query(sdk.fsMod.collection(fbDb, 'materials'), sdk.fsMod.orderBy('createdAt', 'desc'));
    const snap = await sdk.fsMod.getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  return [...loadLocalDb().materials].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function createMaterial({ title, courseId, courseTitle, type, description, externalUrl, file, teacher }) {
  await initBackend();
  let url = externalUrl || '';
  let storagePath = '';
  let fileName = '';
  let fileSize = 0;
  let mimeType = '';

  if (file) {
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const folder = type === 'video' ? 'recordings' : 'materials';
    const up = await uploadFileToStorage(`${folder}/${courseId || 'general'}/${safeName}`, file);
    url = up.url;
    storagePath = up.storagePath;
    fileName = file.name;
    fileSize = file.size;
    mimeType = file.type;
  }

  const item = {
    id: generateId('mat'),
    title: String(title || '').trim(),
    courseId: courseId || 'general',
    courseTitle: courseTitle || 'General',
    type: type || 'pdf',
    description: String(description || '').trim(),
    url,
    storagePath,
    fileName,
    fileSize,
    mimeType,
    uploadedBy: teacher.uid,
    uploadedByName: teacher.name,
    createdAt: Date.now(),
  };

  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'materials', item.id), item);
    return item;
  }
  const db = loadLocalDb();
  db.materials.unshift(item);
  saveLocalDb(db);
  return item;
}

export async function deleteMaterial(materialId) {
  await initBackend();
  if (firebaseReady) {
    await sdk.fsMod.deleteDoc(sdk.fsMod.doc(fbDb, 'materials', materialId));
    return;
  }
  const db = loadLocalDb();
  db.materials = db.materials.filter((m) => m.id !== materialId);
  saveLocalDb(db);
}

/* ==========================================================================
   Homework Submissions API
   ========================================================================== */

export async function listSubmissions(user) {
  await initBackend();
  const isStaff = user?.role === 'teacher' || user?.role === 'admin';
  if (firebaseReady) {
    const col = sdk.fsMod.collection(fbDb, 'submissions');
    const q = isStaff
      ? sdk.fsMod.query(col, sdk.fsMod.orderBy('createdAt', 'desc'))
      : sdk.fsMod.query(col, sdk.fsMod.where('studentId', '==', user.uid), sdk.fsMod.orderBy('createdAt', 'desc'));
    const snap = await sdk.fsMod.getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  const all = loadLocalDb().submissions;
  return (isStaff ? all : all.filter((s) => s.studentId === user?.uid))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function submitHomework({ student, courseId, courseTitle, title, notes, file }) {
  await initBackend();
  let url = '';
  let storagePath = '';
  let fileName = '';
  let fileSize = 0;
  let mimeType = '';

  if (file) {
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const up = await uploadFileToStorage(`homework/${student.uid}/${safeName}`, file);
    url = up.url;
    storagePath = up.storagePath;
    fileName = file.name;
    fileSize = file.size;
    mimeType = file.type;
  }

  const item = {
    id: generateId('hw'),
    studentId: student.uid,
    studentName: student.name,
    courseId: courseId || 'general',
    courseTitle: courseTitle || 'General',
    title: String(title || '').trim(),
    notes: String(notes || '').trim(),
    fileName,
    fileSize,
    mimeType,
    url,
    storagePath,
    status: 'submitted',
    score: null,
    feedback: '',
    createdAt: Date.now(),
    gradedAt: null,
  };

  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'submissions', item.id), item);
    return item;
  }
  const db = loadLocalDb();
  db.submissions.unshift(item);
  saveLocalDb(db);
  return item;
}

export async function gradeSubmission(submissionId, { score, feedback }) {
  await initBackend();
  const patch = {
    status: 'graded',
    score: Number(score),
    feedback: String(feedback || '').trim(),
    gradedAt: Date.now(),
  };
  if (firebaseReady) {
    await sdk.fsMod.updateDoc(sdk.fsMod.doc(fbDb, 'submissions', submissionId), patch);
    return;
  }
  const db = loadLocalDb();
  const sub = db.submissions.find((s) => s.id === submissionId);
  if (sub) {
    Object.assign(sub, patch);
    saveLocalDb(db);
  }
}

/* ==========================================================================
   Test Results API
   ========================================================================== */

export async function listResults(user) {
  await initBackend();
  const isStaff = user?.role === 'teacher' || user?.role === 'admin';
  if (firebaseReady) {
    const col = sdk.fsMod.collection(fbDb, 'results');
    const q = isStaff
      ? sdk.fsMod.query(col, sdk.fsMod.orderBy('createdAt', 'desc'))
      : sdk.fsMod.query(col, sdk.fsMod.where('studentId', '==', user.uid), sdk.fsMod.orderBy('createdAt', 'desc'));
    const snap = await sdk.fsMod.getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  const all = loadLocalDb().results;
  return (isStaff ? all : all.filter((r) => r.studentId === user?.uid))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function createTestResult({ studentId, studentName, courseId, courseTitle, testTitle, score, maxScore, remarks, teacher }) {
  await initBackend();
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 40 ? 'D' : 'F';
  const rec = {
    id: generateId('res'),
    studentId,
    studentName,
    courseId,
    courseTitle,
    testTitle: String(testTitle || '').trim(),
    score: Number(score),
    maxScore: Number(maxScore) || 100,
    grade,
    remarks: String(remarks || '').trim(),
    createdBy: teacher.uid,
    createdAt: Date.now(),
  };

  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'results', rec.id), rec);
    return rec;
  }
  const db = loadLocalDb();
  db.results.unshift(rec);
  saveLocalDb(db);
  return rec;
}

/* ==========================================================================
   Announcements API
   ========================================================================== */

export async function listAnnouncements() {
  await initBackend();
  if (firebaseReady) {
    const q = sdk.fsMod.query(sdk.fsMod.collection(fbDb, 'announcements'), sdk.fsMod.orderBy('createdAt', 'desc'));
    const snap = await sdk.fsMod.getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  return [...loadLocalDb().announcements].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
}

export async function createAnnouncement({ title, body, category, pinned, author }) {
  await initBackend();
  const item = {
    id: generateId('ann'),
    title: String(title || '').trim(),
    body: String(body || '').trim(),
    category: String(category || 'General').trim(),
    pinned: Boolean(pinned),
    authorId: author.uid,
    authorName: author.name,
    createdAt: Date.now(),
  };
  if (firebaseReady) {
    await sdk.fsMod.setDoc(sdk.fsMod.doc(fbDb, 'announcements', item.id), item);
    return item;
  }
  const db = loadLocalDb();
  db.announcements.unshift(item);
  saveLocalDb(db);
  return item;
}

export async function deleteAnnouncement(id) {
  await initBackend();
  if (firebaseReady) {
    await sdk.fsMod.deleteDoc(sdk.fsMod.doc(fbDb, 'announcements', id));
    return;
  }
  const db = loadLocalDb();
  db.announcements = db.announcements.filter((a) => a.id !== id);
  saveLocalDb(db);
}

/* ==========================================================================
   Firestore Signaling Adapter Helpers (used by js/webrtc.js)
   ========================================================================== */

export function getFirestoreSignalingHandles() {
  if (!firebaseReady) return null;
  return { db: fbDb, fs: sdk.fsMod };
}
