/**
 * Learn Coding with Sunil — Online Classroom
 * Authentication & Role-Based Access Controller
 */

import {
  initBackend,
  isFirebaseLive,
  getActiveUser,
  onAuthChange,
  registerUser,
  loginUser,
  loginWithGoogle,
  sendPasswordReset,
  logoutUser,
} from './firebase.js';
import { bindPasswordToggles, renderBackendModeBanner, showToast } from './app.js';

export function isStaffRole(user) {
  return user?.role === 'teacher' || user?.role === 'admin';
}

export function isAdminRole(user) {
  return user?.role === 'admin';
}

/**
 * Guard protected pages (dashboard.html, classroom.html).
 * Redirects unauthenticated visitors to login.html while preserving return URL.
 */
export async function requireAuth() {
  const { isFirebaseLive: live } = await initBackend();
  renderBackendModeBanner(live);

  return new Promise((resolve) => {
    let resolved = false;
    const unsub = onAuthChange((user) => {
      if (resolved) return;
      resolved = true;
      unsub();
      if (!user) {
        const next = encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
        window.location.replace(`./login.html?next=${next}`);
        return;
      }
      resolve(user);
    });
  });
}

export async function getOptionalUser() {
  const { isFirebaseLive: live } = await initBackend();
  renderBackendModeBanner(live);
  return getActiveUser();
}

export async function signOutAndRedirect(to = './index.html') {
  await logoutUser();
  window.location.href = to;
}

/**
 * Hydrate header auth buttons on public pages (index.html, courses.html).
 */
export async function hydratePublicNavAuth() {
  const user = await getOptionalUser();
  const container = document.querySelector('[data-nav-auth]');
  if (!container) return user;

  if (user) {
    container.innerHTML = '';
    const dash = document.createElement('a');
    dash.href = './dashboard.html';
    dash.className = 'btn btn-primary btn-sm';
    dash.textContent = user.role === 'admin' ? 'Admin Dashboard' : user.role === 'teacher' ? 'Teacher Dashboard' : 'My Dashboard';
    container.appendChild(dash);
  }
  return user;
}

function setFormAlert(el, message, type = 'error') {
  if (!el) return;
  el.className = `form-alert ${type}`;
  el.textContent = message;
}

/**
 * Bind login.html form and actions.
 */
export async function initLoginPage() {
  bindPasswordToggles();
  const { isFirebaseLive: live } = await initBackend();
  renderBackendModeBanner(live);

  const form = document.getElementById('login-form');
  const alertEl = document.getElementById('login-alert');
  const submitBtn = document.getElementById('login-submit');
  const googleBtn = document.getElementById('google-signin-btn');
  const resetBtn = document.getElementById('forgot-password-btn');
  const demoBox = document.getElementById('local-demo-box');

  const params = new URLSearchParams(window.location.search);
  const rawNext = params.get('next') || './dashboard.html';
  // Prevent open-redirect attacks AND preserve deployment subpath (e.g. GitHub Pages /repo-name/)
  let nextUrl = './dashboard.html';
  try {
    const trimmed = rawNext.trim();
    if (!trimmed.includes('\\') && !trimmed.startsWith('//') && !trimmed.startsWith('.//')) {
      const parsed = new URL(trimmed, window.location.href);
      const baseDir = new URL('./', window.location.href).pathname;
      if (
        parsed.origin === window.location.origin &&
        parsed.pathname.startsWith(baseDir) &&
        /\.html$/i.test(parsed.pathname)
      ) {
        nextUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    }
  } catch {
    nextUrl = './dashboard.html';
  }

  if (demoBox) demoBox.hidden = live;
  if (googleBtn) googleBtn.hidden = !live;

  // Quick-fill buttons visible ONLY in Local Preview Mode
  document.querySelectorAll('[data-demo-fill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emailInput = document.getElementById('login-email');
      const passInput = document.getElementById('login-password');
      if (btn.dataset.demoFill === 'teacher') {
        emailInput.value = 'sunil@learncodingwithsunil.local';
        passInput.value = 'Sunil@2026';
      } else {
        emailInput.value = 'student@learncodingwithsunil.local';
        passInput.value = 'Student@2026';
      }
      setFormAlert(alertEl, 'Demo credentials filled. Click Sign In to enter.', 'info');
    });
  });

  if (googleBtn) {
    googleBtn.addEventListener('click', async () => {
      try {
        googleBtn.disabled = true;
        await loginWithGoogle();
        window.location.href = nextUrl;
      } catch (err) {
        setFormAlert(alertEl, err?.message || 'Google Sign-In failed.', 'error');
      } finally {
        googleBtn.disabled = false;
      }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      const email = document.getElementById('login-email')?.value?.trim();
      if (!email) {
        setFormAlert(alertEl, 'Enter your email address first, then click Forgot password.', 'info');
        return;
      }
      try {
        await sendPasswordReset(email);
        setFormAlert(alertEl, 'Password reset email sent. Check your inbox.', 'success');
      } catch (err) {
        setFormAlert(alertEl, err?.message || 'Unable to send password reset email.', 'info');
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';
      setFormAlert(alertEl, '');

      try {
        await loginUser({ email, password });
        showToast('Welcome back!', 'success');
        window.location.href = nextUrl;
      } catch (err) {
        setFormAlert(alertEl, friendlyAuthError(err), 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
      }
    });
  }
}

/**
 * Bind register.html form and validation.
 */
export async function initRegisterPage() {
  bindPasswordToggles();
  const { isFirebaseLive: live } = await initBackend();
  renderBackendModeBanner(live);

  const form = document.getElementById('register-form');
  const alertEl = document.getElementById('register-alert');
  const submitBtn = document.getElementById('register-submit');
  const passEl = document.getElementById('reg-password');
  const confirmEl = document.getElementById('reg-confirm');

  if (confirmEl && passEl) {
    const syncMatch = () => {
      if (confirmEl.value && confirmEl.value !== passEl.value) {
        confirmEl.setCustomValidity('Passwords do not match.');
      } else {
        confirmEl.setCustomValidity('');
      }
    };
    confirmEl.addEventListener('input', syncMatch);
    passEl.addEventListener('input', syncMatch);
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (confirmEl && passEl && confirmEl.value !== passEl.value) {
        confirmEl.setCustomValidity('Passwords do not match.');
      }
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const name = document.getElementById('reg-name').value.trim();
      const email = document.getElementById('reg-email').value.trim();
      const password = passEl.value;
      const targetCourse = document.getElementById('reg-course')?.value || '';

      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';
      setFormAlert(alertEl, '');

      try {
        await registerUser({ name, email, password, targetCourse });
        showToast('Account created! Welcome to Learn Coding with Sunil.', 'success');
        window.location.href = './dashboard.html';
      } catch (err) {
        setFormAlert(alertEl, friendlyAuthError(err), 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Student Account';
      }
    });
  }
}

function friendlyAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a moment and try again.';
  }
  return err?.message || 'Authentication failed. Please try again.';
}
