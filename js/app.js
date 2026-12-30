/**
 * Learn Coding with Sunil — Online Classroom
 * Shared App Utilities, Branding, Course Seed Data & UI Helpers
 * Founder: Sunil Sanjay Jadhav • Code • Learn • Grow
 */

export const BRAND = {
  name: 'Learn Coding with Sunil',
  subtitle: 'Online Classroom',
  fullTitle: 'Learn Coding with Sunil – Online Classroom',
  founder: 'Sunil Sanjay Jadhav',
  tagline: 'Code • Learn • Grow',
  email: 'contact@learncodingwithsunil.example',
};

export const COURSES_SEED = [
  {
    id: 'c-programming',
    slug: 'c-programming',
    title: 'C Programming',
    code: 'C',
    category: 'Systems & Core',
    level: 'Beginner',
    duration: '8 Weeks',
    lessonsCount: 24,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Master fundamentals of programming with pointers, memory management, arrays, structures, and file handling in C.',
    modules: [
      'Variables, Data Types & Operators',
      'Control Flow, Loops & Functions',
      'Arrays, Strings & Multi-Dimensional Arrays',
      'Pointers, Dynamic Memory & Calloc/Malloc',
      'Structures, Unions & File I/O Projects',
    ],
  },
  {
    id: 'cpp',
    slug: 'cpp',
    title: 'C++',
    code: 'C++',
    category: 'Systems & Core',
    level: 'Intermediate',
    duration: '10 Weeks',
    lessonsCount: 30,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Learn modern C++ object-oriented design, templates, STL containers, algorithms, and competitive coding problem solving.',
    modules: [
      'Classes, Objects & Constructors',
      'Inheritance, Polymorphism & Abstraction',
      'Templates, Exception Handling & Smart Pointers',
      'STL: Vector, Map, Set, Priority Queue',
      'Data Structures & Problem Solving Lab',
    ],
  },
  {
    id: 'python',
    slug: 'python',
    title: 'Python',
    code: 'PY',
    category: 'Core & AI',
    level: 'Beginner',
    duration: '8 Weeks',
    lessonsCount: 28,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Write clean, readable Python for automation, backend APIs, data analysis, and foundational AI workflows.',
    modules: [
      'Python Syntax, Lists, Tuples & Dicts',
      'Functions, Modules & Virtual Environments',
      'OOP, Decorators & Generators',
      'File Handling, JSON & HTTP APIs',
      'Automation & Mini Data Projects',
    ],
  },
  {
    id: 'java',
    slug: 'java',
    title: 'Java',
    code: 'JV',
    category: 'Core & Backend',
    level: 'Intermediate',
    duration: '10 Weeks',
    lessonsCount: 32,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Build robust object-oriented applications using Java, Collections Framework, multithreading, JDBC, and clean architecture.',
    modules: [
      'JVM Architecture & Core Java Syntax',
      'OOP Principles & Interfaces',
      'Collections Framework & Streams API',
      'Exception Handling & Multithreading',
      'Database Connectivity & Console Capstone',
    ],
  },
  {
    id: 'web-development',
    slug: 'web-development',
    title: 'Web Development',
    code: 'WEB',
    category: 'Web & UI',
    level: 'Beginner–Pro',
    duration: '12 Weeks',
    lessonsCount: 38,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'End-to-end full-stack web engineering covering responsive layouts, browser APIs, Firebase backends, authentication, and deployment.',
    modules: [
      'How the Web Works: HTTP, DNS & Hosting',
      'Responsive UI Architecture & Accessibility',
      'Client-Side State, Fetch & Real-Time Apps',
      'Firebase Auth, Firestore & Security Rules',
      'Production Deployment & Performance Audits',
    ],
  },
  {
    id: 'html-css',
    slug: 'html-css',
    title: 'HTML & CSS',
    code: 'UI',
    category: 'Web & UI',
    level: 'Beginner',
    duration: '6 Weeks',
    lessonsCount: 20,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Craft semantic, accessible HTML5 pages styled with modern CSS3 Grid, Flexbox, container queries, dark mode, and animations.',
    modules: [
      'Semantic HTML5 & Accessible Forms',
      'CSS Box Model, Variables & Typography',
      'Flexbox & CSS Grid Layout Systems',
      'Responsive Design for Mobile & Tablet',
      'Transitions, Dark Mode & Portfolio Project',
    ],
  },
  {
    id: 'javascript',
    slug: 'javascript',
    title: 'JavaScript',
    code: 'JS',
    category: 'Web & UI',
    level: 'Intermediate',
    duration: '9 Weeks',
    lessonsCount: 30,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Deep dive into modern ES6+ JavaScript, DOM events, async/await, WebRTC real-time media, modules, and debugging.',
    modules: [
      'Scope, Closures & Modern ES6+ Syntax',
      'DOM Manipulation, Events & Forms',
      'Promises, Async/Await & Error Handling',
      'Web APIs: Canvas, MediaDevices & Storage',
      'Real-Time WebRTC & Modular App Patterns',
    ],
  },
  {
    id: 'artificial-intelligence',
    slug: 'artificial-intelligence',
    title: 'Artificial Intelligence',
    code: 'AI',
    category: 'Core & AI',
    level: 'Intermediate',
    duration: '10 Weeks',
    lessonsCount: 26,
    instructorName: 'Sunil Sanjay Jadhav',
    summary: 'Practical AI concepts including machine learning foundations, computer vision with MediaPipe face landmarks, and LLM app design.',
    modules: [
      'AI & Machine Learning Mental Models',
      'Data Preprocessing & Evaluation Metrics',
      'Computer Vision & MediaPipe Landmarks',
      'Privacy-First Edge AI in the Browser',
      'Prompt Engineering & Applied AI Project',
    ],
  },
];

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3z"/></svg>',
  videoOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/><path d="M10.66 5H14a2 2 0 0 1 2 2v3.34l6-3.34v10l-2.67-1.48"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="22"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  mask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10c3-2 6-3 9-3s6 1 9 3v3c0 5-4 8-9 8s-9-3-9-8v-3z"/><circle cx="8.5" cy="12" r="1.3"/><circle cx="15.5" cy="12" r="1.3"/></svg>',
  screen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.2.6.8 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
};

/**
 * Strict HTML escaping to prevent XSS whenever rendering user content.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Format timestamp (ms or ISO string or Firestore Timestamp) cleanly.
 */
export function formatDateTime(ts) {
  if (!ts) return '—';
  const date = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(ts) {
  if (!ts) return '';
  const date = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function generateId(prefix = 'id') {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function generateClassCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'LCS-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateSecureToken(length = 24) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}

/**
 * Validate uploaded files strictly by MIME type, extension, and size.
 */
export function validateUploadFile(file, kind = 'material') {
  if (!file) return { ok: false, error: 'Please select a file.' };

  const rules = {
    material: {
      maxBytes: 25 * 1024 * 1024,
      maxLabel: '25 MB',
      exts: /\.(pdf|txt|md|doc|docx|ppt|pptx|zip|png|jpg|jpeg|webp)$/i,
      mimes: [
        'application/pdf', 'text/plain', 'text/markdown', 'application/zip',
        'image/png', 'image/jpeg', 'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ],
    },
    homework: {
      maxBytes: 15 * 1024 * 1024,
      maxLabel: '15 MB',
      exts: /\.(pdf|txt|zip|c|cpp|py|java|js|html|css|png|jpg|jpeg|webp|docx)$/i,
      mimes: [
        'application/pdf', 'text/plain', 'application/zip',
        'image/png', 'image/jpeg', 'image/webp', 'text/html', 'text/css',
        'application/javascript', 'text/javascript',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
    },
    video: {
      maxBytes: 500 * 1024 * 1024,
      maxLabel: '500 MB',
      exts: /\.(mp4|webm|ogg|mov)$/i,
      mimes: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'],
    },
    mask: {
      maxBytes: 10 * 1024 * 1024,
      maxLabel: '10 MB',
      exts: /\.(png|webp|svg)$/i,
      mimes: ['image/png', 'image/webp', 'image/svg+xml'],
    },
  };

  const rule = rules[kind] || rules.material;
  const extMatch = rule.exts.test(file.name || '');
  const mimeMatch = !file.type || rule.mimes.includes(file.type);
  if (!extMatch && !mimeMatch) {
    return { ok: false, error: `Unsupported file type "${file.name}".` };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'The selected file is empty.' };
  }
  if (file.size > rule.maxBytes) {
    return { ok: false, error: `File exceeds the maximum allowed size (${rule.maxLabel}).` };
  }
  return { ok: true };
}

/**
 * Validate URLs safely (blocks javascript: and data: XSS vectors).
 */
export function isSafeHttpUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Toast Notifications
 */
let toastContainer = null;
export function showToast(message, type = 'info', durationMs = 3400) {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    toastContainer.setAttribute('aria-live', 'polite');
    toastContainer.setAttribute('aria-atomic', 'false');
    document.body.appendChild(toastContainer);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 220);
  }, durationMs);
}

/**
 * Copy text to clipboard with graceful fallback.
 */
export async function copyToClipboard(text, successMsg = 'Copied to clipboard.') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg, 'success');
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    showToast(ok ? successMsg : 'Unable to copy automatically.', ok ? 'success' : 'warning');
    return ok;
  }
}

/**
 * Theme Management (Dark mode default; supports manual Light/Dark toggle)
 */
const THEME_KEY = 'lcs_theme_preference';

export function applySavedTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  return theme;
}

export function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
  updateThemeButtons(next);
  return next;
}

export function updateThemeButtons(theme) {
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('title', theme === 'dark' ? 'Light mode' : 'Dark mode');
    btn.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
  });
}

/**
 * Initialize common header nav toggle, theme buttons, and dialog fallbacks.
 */
export function initCommonUI() {
  const theme = applySavedTheme();
  updateThemeButtons(theme);

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => toggleTheme());
  });

  // Mobile header menu toggle
  const menuBtn = document.querySelector('[data-mobile-menu]');
  const navLinks = document.querySelector('[data-nav-links]');
  if (menuBtn && navLinks) {
    menuBtn.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // Fallback light dismiss for <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    });
  }

  // Dialog close buttons via [data-close-dialog]
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg) dlg.close('cancel');
    });
  });
}

/**
 * Set current year in footer.
 */
export function initFooterYear() {
  document.querySelectorAll('[data-year]').forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
}

/**
 * Render password visibility toggle handler.
 */
export function bindPasswordToggles() {
  document.querySelectorAll('[data-password-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.passwordToggle);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(show));
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });
}

/**
 * Show a non-blocking banner indicating whether Firebase backend is live or local preview.
 */
export function renderBackendModeBanner(isFirebaseLive) {
  const slot = document.getElementById('backend-mode-banner');
  if (!slot) return;
  if (isFirebaseLive) {
    slot.hidden = true;
    return;
  }
  slot.hidden = false;
  slot.className = 'mode-banner';
  slot.innerHTML =
    '<strong>Local Preview Mode:</strong> Data is stored in your browser (IndexedDB/localStorage) and live video works across tabs on this device. ' +
    'Copy <code>js/firebase-config.example.js</code> to <code>js/firebase-config.js</code> to enable multi-device Firebase Auth, Firestore &amp; Storage.';
}
