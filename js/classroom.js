/**
 * Learn Coding with Sunil — Online Classroom
 * Live Classroom Controller (`classroom.html`)
 * Coordinates: Auth check -> Pre-join Mask Preview -> WebRTC -> Chat & Attendance
 */

import {
  copyToClipboard,
  escapeHtml,
  formatTime,
  initCommonUI,
  showToast,
} from './app.js';
import { isStaffRole, requireAuth } from './auth.js';
import {
  getClassById,
  markAttendance,
  sendClassMessage,
  subscribeClassMessages,
  updateClassStatus,
} from './firebase.js';
import { NinjaMaskPipeline } from './face-mask.js';
import { ClassroomRTC } from './webrtc.js';

initCommonUI();

const user = await requireAuth();
const params = new URLSearchParams(window.location.search);
let classId = (params.get('class') || 'LCS-PY101').trim().toUpperCase();
const urlToken = params.get('token') || '';

let classDoc = await getClassById(classId);
const isTeacher = isStaffRole(user);

// Elements
const lobbySection = document.getElementById('lobby-section');
const liveSection = document.getElementById('live-section');
const liveControls = document.getElementById('live-controls');
const lobbyCanvas = document.getElementById('lobby-canvas');
const liveLocalCanvas = document.getElementById('live-local-canvas');
const lobbyAlert = document.getElementById('lobby-alert');
const classIdInput = document.getElementById('lobby-class-id');
const headerTitle = document.getElementById('class-header-title');
const headerClassBadge = document.getElementById('class-id-badge');
const privacyStatusBadge = document.getElementById('privacy-status-badge');
const connStatusBadge = document.getElementById('conn-status-badge');
const lobbyPrivacyPill = document.getElementById('lobby-privacy-pill');
const lobbyFpsPill = document.getElementById('lobby-fps-pill');
const localTilePrivacy = document.getElementById('local-tile-privacy');
const localTileName = document.getElementById('local-tile-name');
const maskOffDialog = document.getElementById('mask-off-dialog');

classIdInput.value = classId;
headerClassBadge.textContent = `Class: ${classId}`;
localTileName.textContent = `${user.name} (You)${isTeacher ? ' • Teacher' : ''}`;

function updateClassMetaUI() {
  const title = classDoc?.title || `Live Classroom ${classId}`;
  headerTitle.textContent = title;
  headerClassBadge.textContent = `Class: ${classId}`;
  document.getElementById('lobby-class-info').textContent = classDoc
    ? `${classDoc.title} • Instructor: ${classDoc.teacherName}`
    : `Joining room ${classId}. Teachers can create scheduled classes from the Dashboard.`;
  document.getElementById('info-class-title').textContent = title;
  document.getElementById('info-class-id').textContent = classId;
  const link = buildJoinLink();
  document.getElementById('info-join-link').value = link;
}

function buildJoinLink() {
  const url = new URL('./classroom.html', window.location.href);
  url.searchParams.set('class', classId);
  if (classDoc?.joinToken) url.searchParams.set('token', classDoc.joinToken);
  else if (urlToken) url.searchParams.set('token', urlToken);
  return url.toString();
}

updateClassMetaUI();

// Initialize local-only Black Ninja Mask privacy pipeline
const maskPipeline = new NinjaMaskPipeline({
  canvas: lobbyCanvas,
  displayName: user.name,
  defaultMaskId: 'black-ninja-cloth',
  onStatusChange: syncPrivacyBadges,
  onMicLevel: (level) => {
    const fill = document.getElementById('lobby-mic-fill');
    if (fill) fill.style.width = `${level}%`;
  },
});

let rtc = null;
let unsubChat = null;
let timerInterval = null;
let joinedAtMs = 0;
let liveFrameRaf = null;
let screenActive = false;

await maskPipeline.init();
renderMaskPickers();

function syncPrivacyBadges(status) {
  let label = 'Mask ON • Shielded';
  let badgeClass = 'badge badge-success';
  if (!status.maskEnabled) {
    label = 'Mask OFF • Unfiltered';
    badgeClass = 'badge badge-danger';
  } else if (!status.cameraEnabled) {
    label = 'Mask Ready • Cam Off';
    badgeClass = 'badge badge-info';
  } else if (status.privacyState === 'masked') {
    label = 'Black Ninja Mask • LOCKED';
    badgeClass = 'badge badge-success';
  } else {
    label = 'Privacy Shield Active';
    badgeClass = 'badge badge-warning';
  }

  privacyStatusBadge.textContent = label;
  privacyStatusBadge.className = badgeClass;
  lobbyPrivacyPill.textContent = label;
  lobbyPrivacyPill.className = badgeClass;
  localTilePrivacy.textContent = status.maskEnabled ? (status.trackingLocked ? 'Mask Locked' : 'Shielded') : 'Unfiltered';
  lobbyFpsPill.textContent = status.aiStatus === 'ready'
    ? `AI Ready • ${status.fps} FPS`
    : status.aiStatus === 'loading'
      ? 'Loading AI…'
      : status.aiStatus === 'error'
        ? 'AI Error (Blocked)'
        : 'AI Idle';

  const maskBtnLobby = document.getElementById('lobby-mask-btn');
  const maskBtnLive = document.getElementById('ctrl-mask');
  if (maskBtnLobby) {
    maskBtnLobby.textContent = status.maskEnabled ? 'Mask: ON' : 'Mask: OFF';
    maskBtnLobby.className = `ctrl-btn ${status.maskEnabled ? 'active' : 'off'}`;
  }
  if (maskBtnLive) {
    maskBtnLive.querySelector('span').textContent = status.maskEnabled ? 'Mask ON' : 'Mask OFF';
    maskBtnLive.className = `ctrl-btn ${status.maskEnabled ? 'active' : 'off'}`;
    maskBtnLive.setAttribute('aria-pressed', String(status.maskEnabled));
  }
  rtc?.updateLocalStatus({
    camOn: status.cameraEnabled,
    micOn: status.micEnabled,
    maskOn: status.maskEnabled,
  });
}

function renderMaskPickers() {
  const masks = maskPipeline.getAllMasks();
  ['lobby-mask-picker', 'live-mask-picker'].forEach((id) => {
    const box = document.getElementById(id);
    if (!box) return;
    box.innerHTML = masks.map((m) => `
      <button type="button" class="mask-choice ${m.id === maskPipeline.activeMaskId ? 'active' : ''}" data-mask-id="${escapeHtml(m.id)}">
        <img src="${escapeHtml(m.src)}" alt="">
        <span>${escapeHtml(m.name)}</span>
      </button>
    `).join('');
    box.querySelectorAll('[data-mask-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        maskPipeline.setActiveMask(btn.dataset.maskId);
        renderMaskPickers();
        showToast(`Mask switched to ${maskPipeline.getActiveMask().name}`, 'info');
      });
    });
  });
}

// Custom PNG mask upload
document.getElementById('custom-mask-input').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const added = await maskPipeline.addCustomMask(file);
    renderMaskPickers();
    showToast(`Custom mask "${added.name}" saved locally!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    e.target.value = '';
  }
});

// Calibration sliders
document.getElementById('cal-scale').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  maskPipeline.setCalibration({ scale: v });
  document.getElementById('cal-scale-val').textContent = `${Math.round(v * 100)}%`;
});
document.getElementById('cal-y').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  maskPipeline.setCalibration({ offsetY: v });
  document.getElementById('cal-y-val').textContent = String(Math.round(v * 100));
});
document.getElementById('lobby-mirror-toggle').addEventListener('change', (e) => {
  maskPipeline.setMirror(e.target.checked);
});

// Safe Mask Toggle (confirms before ever disabling mask privacy)
function requestToggleMask() {
  if (maskPipeline.maskEnabled) {
    maskOffDialog.showModal();
  } else {
    maskPipeline.setMaskEnabled(true);
    showToast('Black Ninja Mask privacy shield re-enabled.', 'success');
  }
}

document.getElementById('mask-off-cancel').addEventListener('click', () => maskOffDialog.close('cancel'));
document.getElementById('mask-off-confirm').addEventListener('click', () => {
  maskPipeline.setMaskEnabled(false);
  maskOffDialog.close('confirm');
  showToast('Warning: Black Ninja Mask is OFF. Raw camera preview active.', 'warning');
});

async function toggleCamera() {
  try {
    if (!maskPipeline.cameraEnabled) {
      await maskPipeline.startCamera({ facingMode: 'user' });
      showToast('Camera started locally behind Black Ninja Mask shield.', 'success');
    } else {
      maskPipeline.stopCamera();
    }
    syncMediaButtons();
  } catch (err) {
    const msg = err?.name === 'NotAllowedError'
      ? 'Camera permission denied. Allow camera access in browser settings to use video.'
      : (err?.message || 'Unable to access camera.');
    lobbyAlert.className = 'form-alert error';
    lobbyAlert.textContent = msg;
    showToast(msg, 'error');
  }
}

async function toggleMic() {
  try {
    if (!maskPipeline.audioStream) {
      const track = await maskPipeline.startMicrophone();
      rtc?.setLocalAudioTrack(track);
    } else {
      maskPipeline.setMicrophoneEnabled(!maskPipeline.micEnabled);
    }
    syncMediaButtons();
  } catch (err) {
    const msg = err?.name === 'NotAllowedError'
      ? 'Microphone permission denied.'
      : (err?.message || 'Unable to access microphone.');
    showToast(msg, 'error');
  }
}

function syncMediaButtons() {
  const camOn = maskPipeline.cameraEnabled;
  const micOn = maskPipeline.micEnabled;

  const lCam = document.getElementById('lobby-cam-btn');
  lCam.textContent = camOn ? 'Camera: ON' : 'Camera: OFF';
  lCam.className = `ctrl-btn ${camOn ? 'active' : 'off'}`;

  const lMic = document.getElementById('lobby-mic-btn');
  lMic.textContent = micOn ? 'Mic: ON' : 'Mic: OFF';
  lMic.className = `ctrl-btn ${micOn ? 'active' : 'off'}`;
  document.getElementById('lobby-mic-status').textContent = micOn ? 'Live mic active' : 'Mic off';

  const cCam = document.getElementById('ctrl-cam');
  cCam.querySelector('span').textContent = camOn ? 'Cam ON' : 'Cam OFF';
  cCam.className = `ctrl-btn ${camOn ? 'active' : 'off'}`;
  cCam.setAttribute('aria-pressed', String(camOn));

  const cMic = document.getElementById('ctrl-mic');
  cMic.querySelector('span').textContent = micOn ? 'Mic ON' : 'Mic OFF';
  cMic.className = `ctrl-btn ${micOn ? 'active' : 'off'}`;
  cMic.setAttribute('aria-pressed', String(micOn));
}

document.getElementById('lobby-cam-btn').addEventListener('click', toggleCamera);
document.getElementById('lobby-mic-btn').addEventListener('click', toggleMic);
document.getElementById('lobby-mask-btn').addEventListener('click', requestToggleMask);
document.getElementById('ctrl-cam').addEventListener('click', toggleCamera);
document.getElementById('ctrl-mic').addEventListener('click', toggleMic);
document.getElementById('ctrl-mask').addEventListener('click', requestToggleMask);

// Copy invite link buttons
document.getElementById('copy-invite-top').addEventListener('click', () => copyToClipboard(buildJoinLink(), 'Class join link copied!'));
document.getElementById('copy-invite-panel').addEventListener('click', () => copyToClipboard(buildJoinLink(), 'Class join link copied!'));

// Side panel tabs
document.querySelectorAll('[data-panel-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.panelTab;
    document.querySelectorAll('[data-panel-tab]').forEach((t) => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-panel-body]').forEach((p) => {
      p.classList.toggle('active', p.dataset.panelBody === target);
    });
  });
});

document.getElementById('ctrl-panel').addEventListener('click', (e) => {
  const closed = liveSection.classList.toggle('panel-closed');
  e.currentTarget.classList.toggle('active', !closed);
  e.currentTarget.setAttribute('aria-pressed', String(!closed));
});

// Mirror processed masked canvas onto live stage tile
function startLiveCanvasMirror() {
  const destCtx = liveLocalCanvas.getContext('2d');
  const draw = () => {
    if (liveSection.hidden) return;
    if (liveLocalCanvas.width !== lobbyCanvas.width || liveLocalCanvas.height !== lobbyCanvas.height) {
      liveLocalCanvas.width = lobbyCanvas.width;
      liveLocalCanvas.height = lobbyCanvas.height;
    }
    destCtx.drawImage(lobbyCanvas, 0, 0);
    liveFrameRaf = requestAnimationFrame(draw);
  };
  liveFrameRaf = requestAnimationFrame(draw);
}

// Join Classroom flow
const joinClassBtn = document.getElementById('join-class-btn');
joinClassBtn.addEventListener('click', async () => {
  const enteredId = classIdInput.value.trim().toUpperCase();
  if (!enteredId) {
    lobbyAlert.className = 'form-alert error';
    lobbyAlert.textContent = 'Please enter a valid Class ID.';
    return;
  }

  joinClassBtn.disabled = true;
  joinClassBtn.textContent = 'Joining…';
  lobbyAlert.className = 'form-alert';
  lobbyAlert.textContent = '';

  try {
    classId = enteredId;
    classDoc = await getClassById(classId);

    // Verify private join token when joining a teacher-created class with a token
    if (classDoc?.joinToken && !isTeacher && urlToken && urlToken !== classDoc.joinToken) {
      lobbyAlert.className = 'form-alert error';
      lobbyAlert.textContent = 'Invalid private class link token. Request the latest link from your teacher.';
      return;
    }

    updateClassMetaUI();

    // Build safe processed outbound stream (canvas-masked video + optional mic audio)
    const safeStream = maskPipeline.getOutboundStream();
    rtc = new ClassroomRTC({
      classId,
      joinToken: urlToken || classDoc?.joinToken || '',
      user,
      localStream: safeStream,
      onRemoteStream: handleRemoteStream,
      onRemoteLeave: handleRemoteLeave,
      onParticipantsChange: renderParticipants,
      onStatusChange: ({ state, signalingMode, detail }) => {
        connStatusBadge.textContent = detail || state;
        connStatusBadge.className = state === 'connected' ? 'badge badge-success hide-mobile' : state === 'reconnecting' ? 'badge badge-warning hide-mobile' : 'badge badge-info hide-mobile';
        document.getElementById('info-signaling').textContent = signalingMode;
      },
      onScreenShareEnded: () => {
        screenActive = false;
        const btn = document.getElementById('ctrl-screen');
        btn.classList.remove('active');
        btn.querySelector('span').textContent = 'Share Screen';
        btn.setAttribute('aria-pressed', 'false');
        showToast('Screen sharing stopped — back to masked camera.', 'info');
      },
    });

    await rtc.join();

    // Switch UI from lobby -> live stage only after signaling succeeds
    lobbySection.hidden = true;
    liveSection.hidden = false;
    liveControls.hidden = false;
    document.getElementById('ctrl-end-class').hidden = !isTeacher;
    document.getElementById('teacher-attendance-box').hidden = !isTeacher;
    startLiveCanvasMirror();

    // Mark student attendance automatically on join
    await markAttendance(classId, user, 'present').catch(() => {});

    if (isTeacher && classDoc && classDoc.status === 'scheduled') {
      await updateClassStatus(classId, 'live').catch(() => {});
    }

    rtc.updateLocalStatus({
      camOn: maskPipeline.cameraEnabled,
      micOn: maskPipeline.micEnabled,
      maskOn: maskPipeline.maskEnabled,
    });

    // Subscribe to class chat
    unsubChat = subscribeClassMessages(classId, renderChatMessages);

    // Class timer
    joinedAtMs = Date.now();
    timerInterval = setInterval(() => {
      const secs = Math.floor((Date.now() - joinedAtMs) / 1000);
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      document.getElementById('class-timer').textContent = `${mm}:${ss}`;
    }, 1000);

    syncMediaButtons();
    showToast(`Joined classroom ${classId}`, 'success');
  } catch (err) {
    await rtc?.leave().catch(() => {});
    rtc = null;
    lobbySection.hidden = false;
    liveSection.hidden = true;
    liveControls.hidden = true;
    const msg = err?.message || 'Unable to join live classroom. Check your connection or signaling server.';
    lobbyAlert.className = 'form-alert error';
    lobbyAlert.textContent = msg;
    showToast(msg, 'error');
  } finally {
    joinClassBtn.disabled = false;
    joinClassBtn.textContent = 'Join Live Class';
  }
});

// Remote video tile management
const videoGrid = document.getElementById('video-grid');

function handleRemoteStream({ peerId, stream, info }) {
  let tile = document.getElementById(`tile-${peerId}`);
  if (!tile) {
    tile = document.createElement('div');
    tile.className = `video-tile ${info?.role === 'teacher' || info?.role === 'admin' ? 'teacher-tile' : ''}`;
    tile.id = `tile-${peerId}`;
    const vid = document.createElement('video');
    vid.autoplay = true;
    vid.playsInline = true;
    vid.srcObject = stream;
    const label = document.createElement('div');
    label.className = 'video-tile-label';
    label.innerHTML = `<span class="tile-pill">${escapeHtml(info?.name || 'Participant')}${info?.role === 'teacher' || info?.role === 'admin' ? ' • Teacher' : ''}</span>` +
      `<span class="tile-pill">${info?.screenOn ? 'Sharing Screen' : (info?.maskOn === false ? 'Cam' : 'Masked')}</span>`;
    tile.append(vid, label);
    videoGrid.appendChild(tile);
  } else {
    const vid = tile.querySelector('video');
    if (vid && vid.srcObject !== stream) vid.srcObject = stream;
  }
}

function handleRemoteLeave(peerId) {
  document.getElementById(`tile-${peerId}`)?.remove();
}

function renderParticipants(list) {
  document.getElementById('people-count').textContent = String(list.length);
  const box = document.getElementById('participants-list');
  box.innerHTML = list.map((p) => `
    <div class="participant-item">
      <div>
        <strong>${escapeHtml(p.name)}${p.self ? ' (You)' : ''}</strong>
        <div class="text-sm text-muted">${escapeHtml(p.role)}</div>
      </div>
      <div class="flex gap-2">
        <span class="badge ${p.micOn ? 'badge-success' : ''}">${p.micOn ? 'Mic' : 'Muted'}</span>
        <span class="badge ${p.maskOn ? 'badge-info' : ''}">${p.screenOn ? 'Screen' : p.maskOn ? 'Mask' : 'Cam'}</span>
      </div>
    </div>
  `).join('');

  // Keep remote video tile badges synchronized with live presence updates
  for (const p of list) {
    if (p.self || !p.peerId) continue;
    const tile = document.getElementById(`tile-${p.peerId}`);
    if (!tile) continue;
    const label = tile.querySelector('.video-tile-label');
    if (label) {
      label.innerHTML = `<span class="tile-pill">${escapeHtml(p.name || 'Participant')}${p.role === 'teacher' || p.role === 'admin' ? ' • Teacher' : ''}</span>` +
        `<span class="tile-pill">${p.screenOn ? 'Sharing Screen' : (p.maskOn === false ? 'Cam' : 'Masked')}</span>`;
    }
  }
}

// Teacher attendance snapshot
document.getElementById('export-attendance-btn').addEventListener('click', async () => {
  await markAttendance(classId, user, 'present');
  showToast('Attendance snapshot saved for this class.', 'success');
});

// Screen Sharing
document.getElementById('ctrl-screen').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (!rtc) return;
  const canvasTrack = maskPipeline.getOutboundStream().getVideoTracks()[0];

  if (!screenActive) {
    try {
      await rtc.startScreenShare(canvasTrack);
      screenActive = true;
      btn.classList.add('active');
      btn.querySelector('span').textContent = 'Stop Share';
      btn.setAttribute('aria-pressed', 'true');
      showToast('Screen sharing started.', 'success');
    } catch (err) {
      if (err?.name !== 'NotAllowedError') {
        showToast(err?.message || 'Unable to start screen sharing.', 'error');
      }
    }
  } else {
    rtc.stopScreenShare(canvasTrack);
    screenActive = false;
    btn.classList.remove('active');
    btn.querySelector('span').textContent = 'Share Screen';
    btn.setAttribute('aria-pressed', 'false');
    showToast('Screen sharing stopped — back to masked camera.', 'info');
  }
});

// Chat (XSS-safe & IME-safe)
function renderChatMessages(messages) {
  const box = document.getElementById('chat-messages');
  if (!messages.length) {
    box.innerHTML = '<div class="text-sm text-muted" style="text-align:center;margin-top:24px">No messages yet. Say hello or ask a coding question!</div>';
    return;
  }
  box.innerHTML = messages.map((m) => `
    <div class="chat-msg ${m.senderId === user.uid ? 'self' : ''}">
      <div class="chat-msg-head">
        <strong>${escapeHtml(m.senderName)}${m.senderRole === 'teacher' || m.senderRole === 'admin' ? ' ★' : ''}</strong>
        <span>${escapeHtml(formatTime(m.createdAt))}</span>
      </div>
      <div>${escapeHtml(m.text)}</div>
    </div>
  `).join('');
  box.scrollTop = box.scrollHeight;
}

document.getElementById('chat-input').addEventListener('keydown', (e) => {
  if (e.isComposing) e.stopPropagation();
});

document.getElementById('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  try {
    await sendClassMessage(classId, { sender: user, text });
  } catch (err) {
    input.value = text;
    showToast(err?.message || 'Could not send chat message.', 'error');
  }
});

// Leave / End Lecture
async function cleanupAndLeave(endClass = false) {
  clearInterval(timerInterval);
  if (liveFrameRaf) cancelAnimationFrame(liveFrameRaf);
  unsubChat?.();
  if (endClass && isTeacher) {
    await updateClassStatus(classId, 'ended').catch(() => {});
  }
  await rtc?.leave();
  maskPipeline.dispose();
  window.location.href = './dashboard.html';
}

document.getElementById('ctrl-leave').addEventListener('click', () => cleanupAndLeave(false));
document.getElementById('ctrl-end-class').addEventListener('click', () => cleanupAndLeave(true));

window.addEventListener('beforeunload', () => {
  rtc?.leave();
  maskPipeline.dispose();
});
