/**
 * Learn Coding with Sunil — Online Classroom
 * Role-Aware Dashboard & Admin Panel Controller (`dashboard.html`)
 */

import {
  copyToClipboard,
  escapeHtml,
  formatBytes,
  formatDateTime,
  initCommonUI,
  isSafeHttpUrl,
  showToast,
  validateUploadFile,
} from './app.js';
import { isAdminRole, isStaffRole, requireAuth, signOutAndRedirect } from './auth.js';
import {
  createAnnouncement,
  createLiveClass,
  createMaterial,
  createTestResult,
  deleteAnnouncement,
  deleteClass,
  deleteCourse,
  deleteMaterial,
  getBackendSummary,
  gradeSubmission,
  listAllAttendanceForUser,
  listAnnouncements,
  listClassAttendance,
  listClasses,
  listCourses,
  listMaterials,
  listResults,
  listSubmissions,
  listUsers,
  markAttendance,
  resolveDownloadUrl,
  saveCourse,
  submitHomework,
  updateClassStatus,
  updateUserRole,
} from './firebase.js';
import { NinjaMaskPipeline } from './face-mask.js';

initCommonUI();

const user = await requireAuth();
const isStaff = isStaffRole(user);
const isAdmin = isAdminRole(user);

// Populate sidebar user identity
document.getElementById('sidebar-user-name').textContent = user.name;
document.getElementById('sidebar-user-email').textContent = user.email || '';
const roleBadge = document.getElementById('sidebar-role-badge');
roleBadge.textContent = user.role;
roleBadge.className = `badge ${isAdmin ? 'badge-danger' : isStaff ? 'badge-warning' : 'badge-info'}`;

document.querySelectorAll('[data-staff-only]').forEach((el) => { el.hidden = !isStaff; });
document.querySelectorAll('[data-admin-only]').forEach((el) => { el.hidden = !isAdmin; });
document.getElementById('logout-btn').addEventListener('click', () => signOutAndRedirect('./index.html'));

// Responsive sidebar drawer
const sidebar = document.getElementById('dashboard-sidebar');
const backdrop = document.getElementById('sidebar-backdrop');
const toggleBtn = document.getElementById('sidebar-toggle-btn');

function setSidebarOpen(open) {
  sidebar.classList.toggle('open', open);
  backdrop.classList.toggle('open', open);
  toggleBtn?.setAttribute('aria-expanded', String(open));
}
toggleBtn?.addEventListener('click', () => setSidebarOpen(!sidebar.classList.contains('open')));
backdrop?.addEventListener('click', () => setSidebarOpen(false));

// View switching
const VIEW_TITLES = {
  overview: 'Overview',
  'live-classes': 'Live Classes',
  materials: 'Notes & Recorded Lectures',
  homework: 'Homework',
  attendance: 'Attendance',
  results: 'Test Results',
  announcements: 'Announcements',
  'mask-studio': 'Black Ninja Mask Test',
  admin: 'Admin Panel',
};

function switchView(viewId) {
  document.querySelectorAll('[data-view-panel]').forEach((p) => {
    p.classList.toggle('active', p.dataset.viewPanel === viewId);
  });
  document.querySelectorAll('.sidebar-btn[data-view]').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === viewId);
  });
  document.getElementById('topbar-title').textContent = VIEW_TITLES[viewId] || 'Dashboard';
  setSidebarOpen(false);
}

document.querySelectorAll('.sidebar-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// State cache
let courses = [];
let classes = [];
let materials = [];
let submissions = [];
let results = [];
let announcements = [];
let users = [];

async function refreshAll() {
  [courses, classes, materials, submissions, results, announcements] = await Promise.all([
    listCourses(),
    listClasses(),
    listMaterials(),
    listSubmissions(user),
    listResults(user),
    listAnnouncements(),
  ]);
  if (isStaff || isAdmin) {
    users = await listUsers().catch(() => []);
  }
  populateSelects();
  renderOverview();
  renderClasses();
  renderMaterials();
  renderHomework();
  await renderAttendance();
  renderResults();
  renderAnnouncements();
  if (isAdmin) renderAdmin();
}

function populateSelects() {
  const courseOptions = courses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('');
  ['cls-course', 'mat-course', 'hw-course', 'res-course'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = courseOptions;
  });

  const stuOptions = users.map((u) => `<option value="${escapeHtml(u.uid)}">${escapeHtml(u.name)} (${escapeHtml(u.role)})</option>`).join('');
  ['att-student', 'res-student'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = stuOptions || '<option value="">No users found</option>';
  });

  const clsOptions = classes.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} — ${escapeHtml(c.title)}</option>`).join('');
  const attCls = document.getElementById('att-class');
  if (attCls) attCls.innerHTML = clsOptions || '<option value="">No classes yet</option>';
}

function joinLinkFor(cls) {
  const url = new URL('./classroom.html', window.location.href);
  url.searchParams.set('class', cls.id);
  if (cls.joinToken) url.searchParams.set('token', cls.joinToken);
  return url.toString();
}

function statusBadge(status) {
  if (status === 'live') return '<span class="badge badge-danger">LIVE NOW</span>';
  if (status === 'ended') return '<span class="badge">Ended</span>';
  return '<span class="badge badge-info">Scheduled</span>';
}

/* ==========================================================================
   1. Overview
   ========================================================================== */
function renderOverview() {
  const enrolledCount = (user.enrolledCourses || []).length;
  const liveCount = classes.filter((c) => c.status === 'live').length;
  const stats = [
    { label: 'Courses Available', value: courses.length, trend: `${enrolledCount} enrolled` },
    { label: 'Live Classes', value: liveCount, trend: `${classes.length} total sessions` },
    { label: 'Notes & Recordings', value: materials.length, trend: 'Ready to view' },
    { label: isStaff ? 'Homework Queue' : 'Test Results', value: isStaff ? submissions.filter((s) => s.status === 'submitted').length : results.length, trend: isStaff ? 'Pending review' : 'Published grades' },
  ];
  document.getElementById('overview-stats').innerHTML = stats.map((s) => `
    <article class="card stat-card">
      <span class="stat-label">${escapeHtml(s.label)}</span>
      <strong class="stat-value">${escapeHtml(s.value)}</strong>
      <span class="stat-trend">${escapeHtml(s.trend)}</span>
    </article>
  `).join('');

  const activeClasses = classes.slice(0, 3);
  document.getElementById('overview-live-list').innerHTML = activeClasses.length
    ? activeClasses.map((c) => `
      <div class="flex items-center justify-between gap-2" style="padding:10px 0;border-top:1px solid var(--border-subtle)">
        <div style="min-width:0">
          <div style="font-weight:600">${escapeHtml(c.title)}</div>
          <div class="text-sm text-muted mono">${escapeHtml(c.id)} • ${escapeHtml(c.courseTitle)}</div>
        </div>
        <a class="btn btn-secondary btn-sm" href="${escapeHtml(joinLinkFor(c))}">Join</a>
      </div>
    `).join('')
    : '<p class="text-sm text-muted">No scheduled classes yet.</p>';

  document.getElementById('overview-announcements').innerHTML = announcements.slice(0, 3).map((a) => `
    <div style="padding:10px 12px;border-radius:10px;background:var(--bg-elevated);border:1px solid var(--border-subtle)">
      <div class="flex items-center justify-between gap-2">
        <strong class="text-sm">${escapeHtml(a.title)}</strong>
        ${a.pinned ? '<span class="badge badge-info">Pinned</span>' : ''}
      </div>
      <p class="text-sm mt-2">${escapeHtml(a.body)}</p>
    </div>
  `).join('') || '<p class="text-sm text-muted">No announcements right now.</p>';

  const enrolledIds = user.enrolledCourses || [];
  const showCourses = enrolledIds.length ? courses.filter((c) => enrolledIds.includes(c.id)) : courses.slice(0, 4);
  document.getElementById('overview-courses').innerHTML = showCourses.map((c) => `
    <div class="card" style="padding:16px">
      <div class="course-icon" style="width:40px;height:40px;font-size:0.9rem">${escapeHtml(c.code || 'C')}</div>
      <h3 class="mt-2" style="font-size:1rem">${escapeHtml(c.title)}</h3>
      <p class="text-sm text-muted mt-2">${escapeHtml(c.duration)} • ${escapeHtml(c.level)}</p>
    </div>
  `).join('');
}

document.getElementById('quick-join-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = document.getElementById('quick-join-id').value.trim().toUpperCase();
  if (!id) return;
  const match = classes.find((c) => c.id === id);
  window.location.href = match ? joinLinkFor(match) : `./classroom.html?class=${encodeURIComponent(id)}`;
});

/* ==========================================================================
   2. Live Classes
   ========================================================================== */
function renderClasses() {
  const tbody = document.getElementById('classes-tbody');
  if (!classes.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-muted">No live classes created yet.</td></tr>';
    return;
  }
  tbody.innerHTML = classes.map((c) => `
    <tr>
      <td><strong>${escapeHtml(c.title)}</strong><div class="text-sm text-muted">${escapeHtml(c.teacherName)} • ${escapeHtml(formatDateTime(c.scheduledFor || c.createdAt))}</div></td>
      <td>${escapeHtml(c.courseTitle)}</td>
      <td class="mono" style="white-space:nowrap">${escapeHtml(c.id)}</td>
      <td>${statusBadge(c.status)}</td>
      <td>
        <div class="flex gap-2" style="flex-wrap:nowrap;white-space:nowrap">
          <a class="btn btn-primary btn-sm" href="${escapeHtml(joinLinkFor(c))}">Join</a>
          <button type="button" class="btn btn-secondary btn-sm" data-copy-class="${escapeHtml(c.id)}">Link</button>
          ${isStaff ? `
            ${c.status !== 'live' ? `<button type="button" class="btn btn-success btn-sm" data-status-class="${escapeHtml(c.id)}" data-status-val="live">Start</button>` : ''}
            ${c.status === 'live' ? `<button type="button" class="btn btn-danger btn-sm" data-status-class="${escapeHtml(c.id)}" data-status-val="ended">End</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-del-class="${escapeHtml(c.id)}">Delete</button>
          ` : ''}
        </div>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-copy-class]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cls = classes.find((x) => x.id === btn.dataset.copyClass);
      if (cls) copyToClipboard(joinLinkFor(cls), 'Private class link copied!');
    });
  });
  tbody.querySelectorAll('[data-status-class]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        btn.disabled = true;
        await updateClassStatus(btn.dataset.statusClass, btn.dataset.statusVal);
        showToast(`Class marked ${btn.dataset.statusVal}.`, 'success');
        await refreshAll();
      } catch (err) {
        showToast(err?.message || 'Failed to update class status.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });
  tbody.querySelectorAll('[data-del-class]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        btn.disabled = true;
        await deleteClass(btn.dataset.delClass);
        showToast('Class deleted.', 'info');
        await refreshAll();
      } catch (err) {
        showToast(err?.message || 'Failed to delete class.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

document.getElementById('create-class-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const title = document.getElementById('cls-title').value.trim();
  const courseId = document.getElementById('cls-course').value;
  const courseTitle = courses.find((c) => c.id === courseId)?.title || 'General';
  const scheduledFor = document.getElementById('cls-schedule').value;
  const status = document.getElementById('cls-status').value;

  if (submitBtn) submitBtn.disabled = true;
  try {
    const created = await createLiveClass({ title, courseId, courseTitle, scheduledFor, status, teacher: user });
    e.target.reset();
    showToast(`Live class ${created.id} created!`, 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to create live class.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

/* ==========================================================================
   3. Study Materials & Recorded Lectures
   ========================================================================== */
function renderMaterials() {
  const grid = document.getElementById('materials-grid');
  if (!materials.length) {
    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><h3>No materials uploaded yet</h3><p>Notes, PDFs, and recorded lectures appear here.</p></div>';
    return;
  }
  grid.innerHTML = materials.map((m) => `
    <article class="card flex" style="flex-direction:column;gap:10px">
      <div class="flex items-center justify-between gap-2">
        <span class="badge badge-info">${escapeHtml(m.type.toUpperCase())}</span>
        <span class="text-sm text-muted">${escapeHtml(m.courseTitle)}</span>
      </div>
      <h3>${escapeHtml(m.title)}</h3>
      <p class="text-sm">${escapeHtml(m.description || 'Study resource uploaded by instructor.')}</p>
      <div class="text-sm text-muted">${escapeHtml(m.fileName || '')} ${m.fileSize ? `• ${escapeHtml(formatBytes(m.fileSize))}` : ''}</div>
      <div class="flex gap-2 flex-wrap mt-2">
        <button type="button" class="btn btn-primary btn-sm" data-open-mat="${escapeHtml(m.id)}">${m.type === 'video' ? 'Watch Lecture' : 'Open / Download'}</button>
        ${isStaff ? `<button type="button" class="btn btn-ghost btn-sm" data-del-mat="${escapeHtml(m.id)}">Delete</button>` : ''}
      </div>
    </article>
  `).join('');

  grid.querySelectorAll('[data-open-mat]').forEach((btn) => {
    btn.addEventListener('click', () => openMaterialPreview(btn.dataset.openMat));
  });
  grid.querySelectorAll('[data-del-mat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        btn.disabled = true;
        await deleteMaterial(btn.dataset.delMat);
        showToast('Resource removed.', 'info');
        await refreshAll();
      } catch (err) {
        showToast(err?.message || 'Failed to remove resource.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

let activeViewerBlobUrl = null;
const viewerDialog = document.getElementById('viewer-dialog');
viewerDialog?.addEventListener('close', () => {
  const body = document.getElementById('viewer-body');
  const vid = body?.querySelector('video');
  if (vid) {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
  }
  if (body) body.innerHTML = '';
  if (activeViewerBlobUrl) {
    URL.revokeObjectURL(activeViewerBlobUrl);
    activeViewerBlobUrl = null;
  }
});

async function openMaterialPreview(id) {
  const m = materials.find((x) => x.id === id);
  if (!m) return;
  const dlg = viewerDialog;
  const body = document.getElementById('viewer-body');
  document.getElementById('viewer-title').textContent = m.title;

  if (m.contentPreview && !m.url) {
    body.innerHTML = `<pre style="white-space:pre-wrap;background:var(--bg-canvas);padding:14px;border-radius:10px;border:1px solid var(--border-subtle);margin:0">${escapeHtml(m.contentPreview)}</pre>`;
    dlg.showModal();
    return;
  }

  const url = await resolveDownloadUrl(m.url);
  if (!url || (!url.startsWith('blob:') && !isSafeHttpUrl(url))) {
    showToast('No downloadable file or valid HTTPS link attached.', 'warning');
    return;
  }

  if (m.type === 'video') {
    if (url.startsWith('blob:')) activeViewerBlobUrl = url;
    body.innerHTML = `<video controls playsinline style="width:100%;border-radius:10px;background:#000" src="${escapeHtml(url)}"></video>`;
    dlg.showModal();
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (m.fileName) a.download = m.fileName;
    a.click();
    if (url.startsWith('blob:')) {
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  }
}

document.getElementById('upload-material-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const title = document.getElementById('mat-title').value.trim();
  const courseId = document.getElementById('mat-course').value;
  const courseTitle = courses.find((c) => c.id === courseId)?.title || 'General';
  const type = document.getElementById('mat-type').value;
  const externalUrl = document.getElementById('mat-url').value.trim();
  const file = document.getElementById('mat-file').files?.[0] || null;
  const description = document.getElementById('mat-desc').value.trim();

  if (externalUrl && !isSafeHttpUrl(externalUrl)) {
    showToast('Please enter a valid http/https URL.', 'error');
    return;
  }
  if (file) {
    const check = validateUploadFile(file, type === 'video' ? 'video' : 'material');
    if (!check.ok) {
      showToast(check.error, 'error');
      return;
    }
  }
  if (!file && !externalUrl) {
    showToast('Please attach a file or provide an HTTPS link.', 'warning');
    return;
  }

  if (submitBtn) submitBtn.disabled = true;
  try {
    await createMaterial({ title, courseId, courseTitle, type, description, externalUrl, file, teacher: user });
    e.target.reset();
    showToast('Resource published successfully!', 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to publish resource.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

/* ==========================================================================
   4. Homework Submissions & Grading
   ========================================================================== */
function renderHomework() {
  const tbody = document.getElementById('homework-tbody');
  if (!submissions.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-muted">No homework submissions yet.</td></tr>';
    return;
  }
  tbody.innerHTML = submissions.map((s) => `
    <tr>
      <td><strong>${escapeHtml(s.title)}</strong><div class="text-sm text-muted">${escapeHtml(s.notes || s.fileName || '')}</div></td>
      <td>${escapeHtml(s.studentName)}</td>
      <td>${escapeHtml(s.courseTitle)}</td>
      <td><span class="badge ${s.status === 'graded' ? 'badge-success' : 'badge-warning'}">${escapeHtml(s.status)}</span></td>
      <td>${s.score !== null && s.score !== undefined ? `<strong>${escapeHtml(s.score)}/100</strong>` : '—'} ${s.feedback ? `<div class="text-sm text-muted">${escapeHtml(s.feedback)}</div>` : ''}</td>
      <td>
        <div class="flex gap-2">
          ${s.url ? `<button type="button" class="btn btn-secondary btn-sm" data-dl-hw="${escapeHtml(s.id)}">File</button>` : ''}
          ${isStaff ? `<button type="button" class="btn btn-primary btn-sm" data-grade-hw="${escapeHtml(s.id)}">Grade</button>` : ''}
        </div>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-dl-hw]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const sub = submissions.find((x) => x.id === btn.dataset.dlHw);
        const url = await resolveDownloadUrl(sub?.url);
        if (!url) return showToast('File unavailable.', 'warning');
        const a = document.createElement('a');
        a.href = url;
        a.download = sub.fileName || 'homework';
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
        if (url.startsWith('blob:')) {
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        }
      } catch (err) {
        showToast(err?.message || 'Unable to download file.', 'error');
      }
    });
  });

  tbody.querySelectorAll('[data-grade-hw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sub = submissions.find((x) => x.id === btn.dataset.gradeHw);
      if (!sub) return;
      document.getElementById('grade-sub-id').value = sub.id;
      document.getElementById('grade-score').value = sub.score ?? 85;
      document.getElementById('grade-feedback').value = sub.feedback || '';
      document.getElementById('grade-dialog').showModal();
    });
  });
}

document.getElementById('homework-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const title = document.getElementById('hw-title').value.trim();
  const courseId = document.getElementById('hw-course').value;
  const courseTitle = courses.find((c) => c.id === courseId)?.title || 'General';
  const notes = document.getElementById('hw-notes').value.trim();
  const file = document.getElementById('hw-file').files?.[0] || null;

  if (file) {
    const check = validateUploadFile(file, 'homework');
    if (!check.ok) {
      showToast(check.error, 'error');
      return;
    }
  }
  if (submitBtn) submitBtn.disabled = true;
  try {
    await submitHomework({ student: user, courseId, courseTitle, title, notes, file });
    e.target.reset();
    showToast('Homework submitted!', 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to submit homework.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

document.getElementById('grade-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const id = document.getElementById('grade-sub-id').value;
  const score = Number(document.getElementById('grade-score').value);
  const feedback = document.getElementById('grade-feedback').value.trim();
  if (submitBtn) submitBtn.disabled = true;
  try {
    await gradeSubmission(id, { score, feedback });
    document.getElementById('grade-dialog').close();
    showToast('Homework graded!', 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to save grade.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

/* ==========================================================================
   5. Attendance
   ========================================================================== */
async function renderAttendance() {
  const tbody = document.getElementById('attendance-tbody');
  let rows = [];
  if (isStaff) {
    for (const cls of classes) {
      const list = await listClassAttendance(cls.id).catch(() => []);
      list.forEach((r) => rows.push({ classId: cls.id, classTitle: cls.title, ...r }));
    }
  } else {
    rows = await listAllAttendanceForUser(user.uid).catch(() => []);
  }
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="text-muted">No attendance records yet. Join a live class to record attendance automatically.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map((r) => `
    <tr>
      <td><strong>${escapeHtml(r.classTitle || r.classId)}</strong><div class="text-sm text-muted mono">${escapeHtml(r.classId)}</div></td>
      <td>${escapeHtml(r.name)}</td>
      <td><span class="badge ${r.status === 'present' ? 'badge-success' : r.status === 'late' ? 'badge-warning' : 'badge-danger'}">${escapeHtml(r.status)}</span></td>
      <td>${escapeHtml(formatDateTime(r.joinedAt || r.updatedAt))}</td>
    </tr>
  `).join('');
}

document.getElementById('attendance-mark-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const classId = document.getElementById('att-class').value;
  const studentUid = document.getElementById('att-student').value;
  const status = document.getElementById('att-status').value;
  const student = users.find((u) => u.uid === studentUid);
  if (!classId || !student) return showToast('Select a class and student.', 'warning');
  try {
    await markAttendance(classId, student, status);
    showToast(`Attendance marked ${status} for ${student.name}.`, 'success');
    await renderAttendance();
  } catch (err) {
    showToast(err?.message || 'Failed to save attendance.', 'error');
  }
});

/* ==========================================================================
   6. Test Results
   ========================================================================== */
function renderResults() {
  const tbody = document.getElementById('results-tbody');
  if (!results.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-muted">No test results published yet.</td></tr>';
    return;
  }
  tbody.innerHTML = results.map((r) => `
    <tr>
      <td><strong>${escapeHtml(r.testTitle)}</strong></td>
      <td>${escapeHtml(r.studentName)}</td>
      <td>${escapeHtml(r.courseTitle)}</td>
      <td class="mono">${escapeHtml(r.score)} / ${escapeHtml(r.maxScore)}</td>
      <td><span class="badge badge-info">${escapeHtml(r.grade)}</span></td>
      <td>${escapeHtml(r.remarks || '—')}</td>
    </tr>
  `).join('');
}

document.getElementById('result-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const studentId = document.getElementById('res-student').value;
  const student = users.find((u) => u.uid === studentId);
  const courseId = document.getElementById('res-course').value;
  const courseTitle = courses.find((c) => c.id === courseId)?.title || 'General';
  const testTitle = document.getElementById('res-title').value.trim();
  const score = Number(document.getElementById('res-score').value);
  const maxScore = Number(document.getElementById('res-max').value);
  const remarks = document.getElementById('res-remarks').value.trim();

  if (!student) return showToast('Please select a student.', 'error');
  if (!(maxScore > 0) || score < 0 || score > maxScore) {
    return showToast('Score must be between 0 and Max score.', 'error');
  }
  if (submitBtn) submitBtn.disabled = true;
  try {
    await createTestResult({ studentId, studentName: student.name, courseId, courseTitle, testTitle, score, maxScore, remarks, teacher: user });
    e.target.reset();
    showToast('Test result published!', 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to publish test result.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

/* ==========================================================================
   7. Announcements
   ========================================================================== */
function renderAnnouncements() {
  const box = document.getElementById('announcements-list');
  if (!announcements.length) {
    box.innerHTML = '<div class="empty-state"><h3>No announcements yet</h3></div>';
    return;
  }
  box.innerHTML = announcements.map((a) => `
    <article class="card">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2">
          <h3>${escapeHtml(a.title)}</h3>
          ${a.pinned ? '<span class="badge badge-info">Pinned</span>' : ''}
          <span class="badge">${escapeHtml(a.category)}</span>
        </div>
        ${isStaff ? `<button type="button" class="btn btn-ghost btn-sm" data-del-ann="${escapeHtml(a.id)}">Delete</button>` : ''}
      </div>
      <p class="mt-2">${escapeHtml(a.body)}</p>
      <div class="text-sm text-muted mt-3">Posted by ${escapeHtml(a.authorName)} • ${escapeHtml(formatDateTime(a.createdAt))}</div>
    </article>
  `).join('');

  box.querySelectorAll('[data-del-ann]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        btn.disabled = true;
        await deleteAnnouncement(btn.dataset.delAnn);
        showToast('Announcement deleted.', 'info');
        await refreshAll();
      } catch (err) {
        showToast(err?.message || 'Failed to delete announcement.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

document.getElementById('announcement-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    await createAnnouncement({
      title: document.getElementById('ann-title').value.trim(),
      category: document.getElementById('ann-cat').value,
      body: document.getElementById('ann-body').value.trim(),
      pinned: document.getElementById('ann-pinned').checked,
      author: user,
    });
    e.target.reset();
    showToast('Announcement posted!', 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to post announcement.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

/* ==========================================================================
   8. Quick Black Ninja Mask Test Studio (Teacher/Admin)
   ========================================================================== */
let dashMask = null;
document.getElementById('dash-cam-btn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (!dashMask) {
    dashMask = new NinjaMaskPipeline({
      canvas: document.getElementById('dash-mask-canvas'),
      displayName: user.name,
      onStatusChange: (s) => {
        const badge = document.getElementById('dash-mask-badge');
        if (!badge) return;
        badge.textContent = !s.maskEnabled ? 'Mask OFF (Unfiltered)' : s.privacyState === 'masked' ? 'Mask LOCKED' : 'Privacy Shield Active';
        badge.className = `badge ${!s.maskEnabled ? 'badge-danger' : 'badge-success'}`;
      },
    });
    await dashMask.init();
  }
  if (!dashMask.cameraEnabled) {
    try {
      await dashMask.startCamera();
      btn.textContent = 'Stop Camera';
    } catch (err) {
      showToast(err.message || 'Camera access denied.', 'error');
    }
  } else {
    dashMask.stopCamera();
    btn.textContent = 'Enable Camera Preview';
  }
});

document.getElementById('dash-mask-toggle')?.addEventListener('click', (e) => {
  if (!dashMask) return showToast('Start camera preview first.', 'info');
  dashMask.setMaskEnabled(!dashMask.maskEnabled);
  e.currentTarget.textContent = dashMask.maskEnabled ? 'Mask: ON' : 'Mask: OFF';
});

/* ==========================================================================
   9. Admin Panel
   ========================================================================== */
function renderAdmin() {
  const summary = getBackendSummary();
  document.getElementById('admin-summary-cards').innerHTML = `
    <div class="card stat-card"><span class="stat-label">Total Users</span><strong class="stat-value">${users.length}</strong><span class="stat-trend">${users.filter((u) => u.role === 'student').length} students</span></div>
    <div class="card stat-card"><span class="stat-label">Courses</span><strong class="stat-value">${courses.length}</strong><span class="stat-trend">Published catalog</span></div>
    <div class="card stat-card"><span class="stat-label">Resources</span><strong class="stat-value">${materials.length}</strong><span class="stat-trend">${announcements.length} announcements</span></div>
  `;

  document.getElementById('admin-users-tbody').innerHTML = users.map((u) => {
    const isSelf = u.uid === user.uid;
    return `
    <tr>
      <td><strong>${escapeHtml(u.name)}${isSelf ? ' (You)' : ''}</strong></td>
      <td>${escapeHtml(u.email)}</td>
      <td><span class="badge badge-info">${escapeHtml(u.role)}</span></td>
      <td>
        <select data-role-user="${escapeHtml(u.uid)}" aria-label="Role for ${escapeHtml(u.name)}" ${isSelf ? 'disabled title="Cannot change your own admin role"' : ''} style="min-height:36px;padding:4px 8px;max-width:140px">
          <option value="student" ${u.role === 'student' ? 'selected' : ''}>student</option>
          <option value="teacher" ${u.role === 'teacher' ? 'selected' : ''}>teacher</option>
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
        </select>
      </td>
    </tr>
  `;
  }).join('');

  document.querySelectorAll('[data-role-user]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await updateUserRole(sel.dataset.roleUser, sel.value);
        showToast('User role updated.', 'success');
        await refreshAll();
      } catch (err) {
        showToast(err?.message || 'Failed to update role.', 'error');
      }
    });
  });

  document.getElementById('admin-courses-tbody').innerHTML = courses.map((c) => `
    <tr>
      <td><strong>${escapeHtml(c.title)}</strong></td>
      <td>${escapeHtml(c.category)}</td>
      <td>${escapeHtml(c.level)}</td>
      <td><button type="button" class="btn btn-ghost btn-sm" data-del-course="${escapeHtml(c.id)}">Delete</button></td>
    </tr>
  `).join('');

  document.querySelectorAll('[data-del-course]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await deleteCourse(btn.dataset.delCourse);
        showToast('Course deleted.', 'info');
        await refreshAll();
      } catch (err) {
        showToast(err?.message || 'Failed to delete course.', 'error');
      }
    });
  });

  document.getElementById('admin-backend-status').innerHTML =
    `Mode: <strong class="text-cyan">${escapeHtml(summary.mode.toUpperCase())}</strong> • ` +
    `WebRTC Signaling: <strong>${escapeHtml(summary.signaling)}</strong>` +
    (summary.projectId ? ` • Firebase Project: <strong class="mono">${escapeHtml(summary.projectId)}</strong>` : ' • Copy <code>js/firebase-config.example.js</code> → <code>js/firebase-config.js</code> for production Firebase.');
}

document.getElementById('admin-course-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    await saveCourse({
      title: document.getElementById('ac-title').value.trim(),
      category: document.getElementById('ac-cat').value.trim(),
      level: document.getElementById('ac-level').value.trim(),
      duration: document.getElementById('ac-dur').value.trim(),
      summary: document.getElementById('ac-summary').value.trim(),
      modules: ['Core Concepts', 'Hands-on Coding Lab', 'Project & Assessment'],
    });
    e.target.reset();
    showToast('Course added to catalog!', 'success');
    await refreshAll();
  } catch (err) {
    showToast(err?.message || 'Failed to add course.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

await refreshAll();

window.addEventListener('beforeunload', () => dashMask?.dispose());
