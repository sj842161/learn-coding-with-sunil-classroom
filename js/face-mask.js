/**
 * Learn Coding with Sunil — Online Classroom
 * Real-Time Black Ninja Mask Privacy Pipeline
 *
 * Reuses the repository's MediaPipe FaceEngine (478 landmarks + blendshapes)
 * and FaceTracker (One-Euro adaptive smoothing + yaw/pitch/roll).
 *
 * STRICT PRIVACY GUARANTEE:
 * - Raw webcam video is attached ONLY to a detached offscreen <video> element.
 * - Raw webcam video is NEVER recorded, NEVER uploaded, and NEVER published
 *   to students when Black Ninja Mask is enabled.
 * - If MediaPipe is loading, errored, or loses face tracking (> 260ms grace),
 *   the output canvas IMMEDIATELY displays a safe Privacy Shield placeholder
 *   and sets privacyState = 'shielded' until tracking resumes.
 * - Only `outputCanvas.captureStream(fps)` is passed to WebRTC.
 */

import { FaceEngine } from './face-engine.js';
import { FaceTracker } from './face-tracking.js';
import { validateUploadFile } from './app.js';

const MASK_DB_NAME = 'LCSCustomMasksDB';
const MASK_STORE = 'masks';

export const BUILT_IN_CLASSROOM_MASKS = [
  {
    id: 'black-ninja-cloth',
    name: 'Cloth Ninja (Default)',
    mode: 'lower-face',
    src: './assets/masks/black-ninja-cloth.svg',
    description: 'Matte-black cloth mask covering nose, mouth & chin. Eyes stay visible.',
    useClothAnchor: true,
    scale: 1.08,
    yOffset: 0,
  },
  {
    id: 'black-ninja-full',
    name: 'Full Tactical Ninja',
    mode: 'full-face',
    src: './assets/masks/black-ninja.svg',
    description: 'Full shinobi weave hood with forehead band & sharp eye slits.',
    useClothAnchor: false,
    scale: 1.24,
    yOffset: -0.05,
  },
  {
    id: 'plain-black',
    name: 'Plain Black Shell',
    mode: 'full-face',
    src: './assets/masks/plain-black.svg',
    description: 'Clean minimal matte obsidian mask.',
    useClothAnchor: false,
    scale: 1.18,
    yOffset: -0.04,
  },
  {
    id: 'sj-signature',
    name: 'SJ Signature',
    mode: 'full-face',
    src: './assets/masks/sj-signature.svg',
    description: 'Sunil Sanjay Jadhav flagship armored mask.',
    useClothAnchor: false,
    scale: 1.24,
    yOffset: -0.05,
  },
];

// MediaPipe landmark indices for seamless lower-face cloth coverage
// Curves cleanly UNDER the eyes (leaving eyes 100% visible) across the nose bridge,
// down both cheeks/jawline, and completely over the chin.
const LOWER_MASK_CONTOUR = [
  127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148,
  152, // chin
  377, 400, 378, 379, 365, 397, 288, 361, 323, 454, 356,
  // upper cheek edge directly below right eye, rising smoothly over nose bridge
  346, 347, 348, 349, 350, 412,
  197, // nose bridge center (keeps eyes clear while fully covering nose)
  188, 121, 120, 119, 118, 117,
];

export class NinjaMaskPipeline {
  constructor(options = {}) {
    this.outputCanvas = options.canvas || document.createElement('canvas');
    this.outputCanvas.width = options.width || 960;
    this.outputCanvas.height = options.height || 540;
    this.ctx = this.outputCanvas.getContext('2d', { willReadFrequently: false });

    // Detached hidden raw video — NEVER rendered to DOM, NEVER sent to WebRTC
    this.rawVideo = document.createElement('video');
    this.rawVideo.muted = true;
    this.rawVideo.playsInline = true;
    this.rawVideo.autoplay = true;

    this.rawStream = null;
    this.audioStream = null;
    this.outboundStream = null;
    this.audioContext = null;
    this.analyser = null;
    this.micData = null;

    this.faceEngine = new FaceEngine({
      maxFaces: 1,
      delegate: options.delegate || 'auto',
      onStatusChange: (info) => {
        this.aiStatus = info.status;
        this.aiDetail = info.detail || '';
        this.onStatusChange(this.getStatus());
      },
    });
    this.tracker = new FaceTracker(options.smoothing ?? 0.68);

    this.aiStatus = 'idle';
    this.aiDetail = '';
    this.maskEnabled = true; // Privacy ON by default!
    this.cameraEnabled = false;
    this.micEnabled = false;
    this.mirror = true;
    this.displayName = options.displayName || 'Sunil Sanjay Jadhav';
    this.activeMaskId = options.defaultMaskId || 'black-ninja-cloth';
    this.customMasks = [];
    this.maskImages = new Map();
    this.logoImg = new Image();
    this.logoImg.src = './assets/logo/sj-logo.svg';

    // Calibration controls
    this.calibration = {
      scale: 1.0,
      offsetY: 0,
      opacity: 1.0,
      smoothing: 0.68,
    };

    // Tracking & fail-safe privacy state
    this.rafId = null;
    this.running = false;
    this.lastFaceSeenMs = 0;
    this.faceLostGraceMs = 260;
    this.trackingLocked = false;
    this.privacyState = 'idle'; // 'idle' | 'masked' | 'shielded' | 'unfiltered' | 'cam-off'
    this.fps = 0;
    this._frameCount = 0;
    this._fpsTimer = performance.now();
    this._db = null;

    this.onStatusChange = options.onStatusChange || (() => {});
    this.onMicLevel = options.onMicLevel || (() => {});
  }

  async init() {
    await this._openMaskDb();
    await this._loadCustomMasks();
    await Promise.allSettled(this.getAllMasks().map((m) => this._loadMaskImage(m)));
    this._drawPrivacyShield('Camera Off', 'Enable camera preview when ready. Your raw webcam is never exposed.');
  }

  getAllMasks() {
    return [...BUILT_IN_CLASSROOM_MASKS, ...this.customMasks];
  }

  getActiveMask() {
    return this.getAllMasks().find((m) => m.id === this.activeMaskId) || BUILT_IN_CLASSROOM_MASKS[0];
  }

  setActiveMask(maskId) {
    this.activeMaskId = maskId;
    const mask = this.getActiveMask();
    if (mask && !this.maskImages.has(mask.id)) {
      this._loadMaskImage(mask);
    }
    this.onStatusChange(this.getStatus());
  }

  setMaskEnabled(enabled) {
    this.maskEnabled = Boolean(enabled);
    this.onStatusChange(this.getStatus());
  }

  setMirror(mirror) {
    this.mirror = Boolean(mirror);
  }

  setDisplayName(name) {
    this.displayName = name || 'Teacher';
  }

  setCalibration(patch = {}) {
    this.calibration = { ...this.calibration, ...patch };
    if (patch.smoothing !== undefined) {
      this.tracker.setSmoothing(patch.smoothing);
    }
  }

  getStatus() {
    return {
      aiStatus: this.aiStatus,
      aiDetail: this.aiDetail,
      cameraEnabled: this.cameraEnabled,
      micEnabled: this.micEnabled,
      maskEnabled: this.maskEnabled,
      trackingLocked: this.trackingLocked,
      privacyState: this.privacyState,
      activeMaskId: this.activeMaskId,
      fps: this.fps,
    };
  }

  async _openMaskDb() {
    return new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      const req = indexedDB.open(MASK_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(MASK_STORE)) {
          db.createObjectStore(MASK_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => { this._db = e.target.result; resolve(this._db); };
      req.onerror = () => resolve(null);
    });
  }

  async _loadCustomMasks() {
    if (!this._db) return [];
    return new Promise((resolve) => {
      try {
        const tx = this._db.transaction(MASK_STORE, 'readonly');
        const req = tx.objectStore(MASK_STORE).getAll();
        req.onsuccess = () => {
          this.customMasks = req.result || [];
          resolve(this.customMasks);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  _loadMaskImage(mask) {
    if (!mask?.src) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.maskImages.set(mask.id, img);
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = mask.src;
    });
  }

  /**
   * Upload & store a custom transparent PNG / WebP / SVG mask locally in IndexedDB.
   */
  async addCustomMask(file) {
    const check = validateUploadFile(file, 'mask');
    if (!check.ok) throw new Error(check.error);

    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read mask file.'));
      reader.readAsDataURL(file);
    });

    const mask = {
      id: `custom-${Date.now()}`,
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 26) || 'Custom Mask',
      mode: 'lower-face',
      src: dataUrl,
      description: 'Custom mask stored locally in your browser.',
      useClothAnchor: true,
      scale: 1.08,
      yOffset: 0,
      isCustom: true,
    };

    const img = await this._loadMaskImage(mask);
    if (!img) throw new Error('Image could not be decoded. Please upload a valid transparent PNG.');

    if (this._db) {
      await new Promise((resolve) => {
        const tx = this._db.transaction(MASK_STORE, 'readwrite');
        tx.objectStore(MASK_STORE).put(mask);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }

    this.customMasks.push(mask);
    this.activeMaskId = mask.id;
    this.onStatusChange(this.getStatus());
    return mask;
  }

  async deleteCustomMask(maskId) {
    this.customMasks = this.customMasks.filter((m) => m.id !== maskId);
    this.maskImages.delete(maskId);
    if (this._db) {
      await new Promise((resolve) => {
        const tx = this._db.transaction(MASK_STORE, 'readwrite');
        tx.objectStore(MASK_STORE).delete(maskId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    if (this.activeMaskId === maskId) {
      this.activeMaskId = 'black-ninja-cloth';
    }
    this.onStatusChange(this.getStatus());
  }

  /**
   * Request camera permission ONLY when explicitly triggered by the user.
   */
  async startCamera({ facingMode = 'user' } = {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera API is unavailable. Please use HTTPS or http://localhost in Chrome.');
    }

    // Show safe shield BEFORE any camera frame can ever appear
    this.privacyState = 'shielded';
    this._drawPrivacyShield('Starting Camera…', 'Initializing local AI face tracking before displaying video.');

    // Kick off MediaPipe FaceLandmarker in parallel with camera request
    const aiReadyPromise = this.faceEngine.isReady()
      ? Promise.resolve(true)
      : this.faceEngine.init({ maxFaces: 1 });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });

      this.rawStream = stream;
      this.rawVideo.srcObject = stream;
      await this.rawVideo.play();

      // Match canvas aspect ratio cleanly up to 960x540 for crisp mobile/desktop performance
      const vw = this.rawVideo.videoWidth || 960;
      const vh = this.rawVideo.videoHeight || 540;
      const scale = Math.min(1, 960 / vw);
      this.outputCanvas.width = Math.round(vw * scale);
      this.outputCanvas.height = Math.round(vh * scale);

      this.cameraEnabled = true;
      this.tracker.reset();
      this._startLoop();
      this.onStatusChange(this.getStatus());

      await aiReadyPromise;
      this.onStatusChange(this.getStatus());
      return true;
    } catch (err) {
      if (this.rawStream) {
        this.rawStream.getTracks().forEach((t) => t.stop());
        this.rawStream = null;
      }
      this.rawVideo.srcObject = null;
      this.cameraEnabled = false;
      this.trackingLocked = false;
      this.privacyState = 'cam-off';
      this._drawPrivacyShield('Camera Unavailable', 'Permission denied or no camera found. Check browser settings.');
      this.onStatusChange(this.getStatus());
      throw err;
    }
  }

  stopCamera() {
    this.cameraEnabled = false;
    this.trackingLocked = false;
    if (this.rawStream) {
      this.rawStream.getTracks().forEach((t) => t.stop());
      this.rawStream = null;
    }
    this.rawVideo.srcObject = null;
    this.tracker.reset();
    this.privacyState = 'cam-off';
    this._drawPrivacyShield('Camera Off', `${this.displayName} • Audio & screen share remain available.`);
    this.onStatusChange(this.getStatus());
  }

  /**
   * Request microphone permission ONLY when triggered by the user.
   */
  async startMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone API is unavailable in this browser context.');
    }
    if (!this.audioStream) {
      this.audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this._setupMicMeter(this.audioStream);
    }
    this.audioStream.getAudioTracks().forEach((t) => { t.enabled = true; });
    this.micEnabled = true;
    this._startLoop(); // Ensure mic level meter runs even when camera is OFF
    this.onStatusChange(this.getStatus());
    return this.audioStream.getAudioTracks()[0] || null;
  }

  setMicrophoneEnabled(enabled) {
    this.micEnabled = Boolean(enabled);
    if (this.audioStream) {
      this.audioStream.getAudioTracks().forEach((t) => { t.enabled = this.micEnabled; });
    }
    this.onStatusChange(this.getStatus());
  }

  stopMicrophone() {
    this.micEnabled = false;
    if (this.audioStream) {
      this.audioStream.getTracks().forEach((t) => t.stop());
      this.audioStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
      this.analyser = null;
    }
    this.onMicLevel(0);
    this.onStatusChange(this.getStatus());
  }

  _setupMicMeter(stream) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);
      this.micData = new Uint8Array(this.analyser.frequencyBinCount);
    } catch {
      // Optional meter
    }
  }

  /**
   * Returns the SAFE outbound MediaStream for WebRTC publishing.
   * Video track ALWAYS comes from `outputCanvas.captureStream(30)` — NEVER from raw getUserMedia!
   */
  getOutboundStream() {
    if (!this.outboundStream) {
      const canvasStream = this.outputCanvas.captureStream(30);
      this.outboundStream = new MediaStream();
      const vTrack = canvasStream.getVideoTracks()[0];
      if (vTrack) this.outboundStream.addTrack(vTrack);
    }
    // Sync audio track cleanly
    const existingAudio = this.outboundStream.getAudioTracks();
    const desiredAudio = this.audioStream?.getAudioTracks()[0] || null;
    if (desiredAudio && !existingAudio.includes(desiredAudio)) {
      existingAudio.forEach((t) => this.outboundStream.removeTrack(t));
      this.outboundStream.addTrack(desiredAudio);
    }
    return this.outboundStream;
  }

  _startLoop() {
    if (this.running) return;
    this.running = true;

    const tick = (now) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);

      // Update mic level meter
      if (this.analyser && this.micEnabled && this.micData) {
        this.analyser.getByteFrequencyData(this.micData);
        let sum = 0;
        for (let i = 0; i < this.micData.length; i += 1) sum += this.micData[i];
        this.onMicLevel(Math.min(100, Math.round((sum / this.micData.length) * 1.45)));
      } else {
        this.onMicLevel(0);
      }

      if (!this.cameraEnabled || !this.rawStream || this.rawVideo.readyState < 2) {
        return;
      }

      this._renderFrame(now);

      this._frameCount += 1;
      if (now - this._fpsTimer >= 1000) {
        this.fps = this._frameCount;
        this._frameCount = 0;
        this._fpsTimer = now;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  _renderFrame(now) {
    const ctx = this.ctx;
    const w = this.outputCanvas.width;
    const h = this.outputCanvas.height;

    // CASE 1: Mask explicitly turned OFF by user
    if (!this.maskEnabled) {
      this._drawRawVideo(ctx, w, h);
      this.trackingLocked = false;
      if (this.privacyState !== 'unfiltered') {
        this.privacyState = 'unfiltered';
        this.onStatusChange(this.getStatus());
      }
      return;
    }

    // CASE 2: Mask ON, but MediaPipe AI engine is NOT ready yet
    if (!this.faceEngine.isReady()) {
      this.trackingLocked = false;
      const title = this.aiStatus === 'error' ? 'Face Tracking Unavailable' : 'Privacy Shield Active';
      const sub = this.aiStatus === 'error'
        ? 'Original camera feed is BLOCKED for privacy. Check internet for MediaPipe model or retry.'
        : (this.aiDetail || 'Loading AI face landmarks locally before showing video…');
      this._drawPrivacyShield(title, sub);
      if (this.privacyState !== 'shielded') {
        this.privacyState = 'shielded';
        this.onStatusChange(this.getStatus());
      }
      return;
    }

    // CASE 3: Mask ON + AI ready -> Detect landmarks on hidden raw video FIRST
    // IMPORTANT: Keep landmarks in native video space for FaceTracker so roll/yaw stay upright
    // (mirroring landmark X alone would flip roll by ~180° and draw the mask upside down!).
    const detection = this.faceEngine.detectVideoFrame(this.rawVideo, now);

    const faces = this.tracker.update(
      detection.faceLandmarks,
      w,
      h,
      now,
      detection.faceBlendshapes,
      false
    );

    if (!faces.length) {
      this.trackingLocked = false;
      const elapsed = now - this.lastFaceSeenMs;
      // FAIL-SAFE: Even during grace period or loss, NEVER show unfiltered face!
      this._drawPrivacyShield(
        elapsed > this.faceLostGraceMs ? 'Face Not Detected — Video Shielded' : 'Re-locking Mask…',
        'Original webcam feed is paused locally until the Black Ninja Mask locks back on.'
      );
      if (this.privacyState !== 'shielded') {
        this.privacyState = 'shielded';
        this.onStatusChange(this.getStatus());
      }
      return;
    }

    this.lastFaceSeenMs = now;
    this.trackingLocked = true;

    // Draw video + matte-black Ninja Mask inside the SAME mirror transform so alignment & rotation match identically
    const activeMask = this.getActiveMask();
    const img = this.maskImages.get(activeMask.id) || null;
    ctx.save();
    if (this.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(this.rawVideo, 0, 0, w, h);
    for (const face of faces) {
      this._drawMaskOnFace(ctx, face, activeMask, img);
    }
    ctx.restore();

    if (this.privacyState !== 'masked') {
      this.privacyState = 'masked';
      this.onStatusChange(this.getStatus());
    }
  }

  _drawRawVideo(ctx, w, h) {
    ctx.save();
    if (this.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(this.rawVideo, 0, 0, w, h);
    ctx.restore();
  }

  /**
   * Draw realistic matte-black cloth Ninja Mask tightly conformed to MediaPipe landmarks.
   * Covers nose bridge, nostrils, cheeks, mouth, jaw & chin while leaving eyes visible.
   */
  _drawMaskOnFace(ctx, face, mask, img) {
    const lm = face.landmarks;
    const w = face.canvasWidth;
    const h = face.canvasHeight;
    if (!lm) return;

    const pt = (idx) => ({ x: lm[idx].x * w, y: lm[idx].y * h });

    ctx.save();
    ctx.globalAlpha = Math.max(0.25, Math.min(1, this.calibration.opacity));

    if (mask.mode === 'lower-face') {
      // 1. Dynamic landmark-locked matte-black cloth base (ZERO gaps at any head angle or speech!)
      if (mask.useClothAnchor) {
        this._drawLandmarkClothBase(ctx, pt, face);
      }

      // 2. Overlay sculpted matte-black cloth SVG (or uploaded custom PNG) aligned to nose-to-chin
      if (img) {
        const noseBridge = pt(197);
        const chin = pt(152);
        const leftCheek = pt(234);
        const rightCheek = pt(454);

        const cheekSpan = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);
        const lowerHeight = Math.hypot(chin.x - noseBridge.x, chin.y - noseBridge.y);
        const lipOpen = face.blendshapes?.lipOpen ?? 0;

        const targetW = cheekSpan * 1.18 * (mask.scale || 1.08) * this.calibration.scale;
        const targetH = lowerHeight * (1.28 + lipOpen * 0.12) * (mask.scale || 1.08) * this.calibration.scale;

        // Position centered horizontally along cheeks & vertically anchored just above nose tip
        const anchorX = (noseBridge.x * 0.55 + chin.x * 0.45);
        const anchorY = noseBridge.y - targetH * 0.09 + this.calibration.offsetY * face.height * 0.25;

        // Perspective foreshortening during yaw turn
        const yawScaleX = Math.max(0.72, 1 - Math.abs(face.yaw) * 0.22);

        ctx.save();
        ctx.translate(anchorX, anchorY);
        ctx.rotate(face.roll);
        ctx.scale(yawScaleX, 1);
        ctx.drawImage(img, -targetW * 0.5, 0, targetW, targetH);
        ctx.restore();
      }
    } else if (img) {
      // Full-face tactical mask mode (black-ninja.svg, plain-black.svg, sj-signature.svg)
      const scaleF = (mask.scale || 1.22) * this.calibration.scale;
      const drawW = face.width * scaleF;
      const drawH = face.height * scaleF * 1.04;
      const yOff = ((mask.yOffset || -0.05) + this.calibration.offsetY * 0.15) * face.height;
      const yawScaleX = Math.max(0.72, 1 - Math.abs(face.yaw) * 0.24);

      ctx.save();
      ctx.translate(face.cx, face.cy + yOff);
      ctx.rotate(face.roll);
      ctx.scale(yawScaleX, 1);
      ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawLandmarkClothBase(ctx, pt, face) {
    const nose = pt(197);
    const chin = pt(152);
    const expandX = 1.07 * this.calibration.scale;
    const expandY = 1.06 * this.calibration.scale;
    const cx = face.cx;
    const cy = (nose.y + chin.y) * 0.5 + this.calibration.offsetY * face.height * 0.25;

    ctx.save();
    ctx.beginPath();
    LOWER_MASK_CONTOUR.forEach((idx, i) => {
      const p = pt(idx);
      const x = cx + (p.x - cx) * expandX;
      const y = cy + (p.y - cy) * expandY;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();

    // Matte-black cotton cloth shading reacting subtly to face position
    const grad = ctx.createLinearGradient(cx, nose.y - 10, cx, chin.y + 18);
    grad.addColorStop(0, '#14161a');
    grad.addColorStop(0.35, '#0b0c0f');
    grad.addColorStop(1, '#050608');
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle soft edge to blend naturally with skin shadow
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.lineWidth = Math.max(2, face.width * 0.02);
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Natural nose-bridge crease highlight
    const lEye = pt(133);
    const rEye = pt(362);
    ctx.beginPath();
    ctx.moveTo(lEye.x - face.width * 0.08, nose.y + face.height * 0.04);
    ctx.quadraticCurveTo(nose.x, nose.y - face.height * 0.015, rEye.x + face.width * 0.08, nose.y + face.height * 0.04);
    ctx.strokeStyle = 'rgba(42, 46, 54, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  _drawPrivacyShield(title, subtitle) {
    const ctx = this.ctx;
    const w = this.outputCanvas.width;
    const h = this.outputCanvas.height;

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, w * 0.65);
    grad.addColorStop(0, '#0f1a30');
    grad.addColorStop(1, '#050810');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle ring behind logo
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (this.logoImg.complete && this.logoImg.naturalWidth > 0) {
      ctx.drawImage(this.logoImg, w * 0.5 - 38, h * 0.42 - 38, 76, 76);
    }

    const maxTextW = Math.max(200, w * 0.86);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = `700 ${Math.round(Math.max(16, w * 0.028))}px "Space Grotesk", Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(title, w * 0.5, h * 0.42 + 90, maxTextW);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 ${Math.round(Math.max(12, w * 0.017))}px Inter, sans-serif`;
    ctx.fillText(subtitle, w * 0.5, h * 0.42 + 120, maxTextW);

    ctx.fillStyle = '#38bdf8';
    ctx.font = `600 ${Math.round(Math.max(11, w * 0.014))}px "JetBrains Mono", monospace`;
    ctx.fillText('PRIVACY GUARD • RAW CAMERA NEVER TRANSMITTED', w * 0.5, h * 0.42 + 152, maxTextW);
  }

  dispose() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.stopCamera();
    this.stopMicrophone();
    this.faceEngine.dispose();
  }
}
