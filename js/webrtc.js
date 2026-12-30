/**
 * Learn Coding with Sunil — Online Classroom
 * Real-Time WebRTC Live Classroom Engine
 *
 * Supports THREE signaling adapters seamlessly:
 * 1. WebSocket Signaling Server (`server/signaling-server.js`) when SIGNALING_WS_URL is set.
 * 2. Firebase Firestore Signaling (`classes/{classId}/peers` + `/signals`) when Firebase is live.
 * 3. BroadcastChannel Signaling for instant same-browser multi-tab live video testing.
 *
 * PRIVACY: Only accepts the SAFE processed outbound stream from NinjaMaskPipeline
 * (`outputCanvas.captureStream(30)` + mic audio). Never requests raw getUserMedia itself.
 */

import {
  getRtcIceConfig,
  getSignalingWsUrl,
  getFirestoreSignalingHandles,
} from './firebase.js';

export class ClassroomRTC {
  constructor(options) {
    this.classId = options.classId;
    this.joinToken = options.joinToken || '';
    this.user = options.user; // { uid, name, role }
    this.peerId = `${options.user.uid}_${Math.random().toString(36).slice(2, 7)}`;
    this.localStream = options.localStream; // Safe canvas-masked stream + optional mic
    this.screenStream = null;
    this.iceConfig = options.iceConfig || getRtcIceConfig();

    this.peers = new Map(); // remotePeerId -> { pc, info, stream }
    this.remoteStreams = new Map();
    this.state = 'idle'; // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed'
    this.signalingMode = 'none';

    this._ws = null;
    this._bc = null;
    this._unsubs = [];
    this._heartbeatTimer = null;

    this.localStatus = {
      camOn: true,
      micOn: false,
      maskOn: true,
      screenOn: false,
    };

    this.onRemoteStream = options.onRemoteStream || (() => {});
    this.onRemoteLeave = options.onRemoteLeave || (() => {});
    this.onParticipantsChange = options.onParticipantsChange || (() => {});
    this.onStatusChange = options.onStatusChange || (() => {});
    this.onScreenShareEnded = options.onScreenShareEnded || (() => {});
    this.onSignalChat = options.onSignalChat || null;
  }

  _setState(state, detail = '') {
    this.state = state;
    this.onStatusChange({ state, signalingMode: this.signalingMode, detail });
  }

  async join() {
    this._setState('connecting', 'Connecting to classroom signaling…');

    const wsUrl = getSignalingWsUrl();
    const fb = getFirestoreSignalingHandles();

    if (wsUrl) {
      this.signalingMode = 'websocket';
      await this._joinViaWebSocket(wsUrl);
    } else if (fb) {
      this.signalingMode = 'firestore';
      await this._joinViaFirestore(fb);
    } else {
      this.signalingMode = 'broadcast-channel';
      this._joinViaBroadcastChannel();
    }

    this._setState('connected', `Connected via ${this.signalingMode}`);
    this._emitParticipants();
  }

  /* ==========================================================================
     Track Management (zero renegotiation drop via replaceTrack)
     ========================================================================== */

  setLocalVideoTrack(videoTrack) {
    if (!videoTrack) return;
    for (const [remotePeerId, entry] of this.peers.entries()) {
      const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        sender.replaceTrack(videoTrack).catch(() => {});
      } else {
        entry.pc.addTrack(videoTrack, this.localStream);
        this._renegotiatePeer(remotePeerId);
      }
    }
  }

  setLocalAudioTrack(audioTrack) {
    if (!audioTrack) return;
    if (!this.localStream.getAudioTracks().includes(audioTrack)) {
      this.localStream.getAudioTracks().forEach((t) => this.localStream.removeTrack(t));
      this.localStream.addTrack(audioTrack);
    }
    for (const [remotePeerId, entry] of this.peers.entries()) {
      const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (sender) {
        sender.replaceTrack(audioTrack).catch(() => {});
      } else {
        entry.pc.addTrack(audioTrack, this.localStream);
        this._renegotiatePeer(remotePeerId);
      }
    }
  }

  async _renegotiatePeer(remotePeerId) {
    const entry = this.peers.get(remotePeerId);
    if (!entry || entry.pc.signalingState !== 'stable') return;
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      await this._sendSignal(remotePeerId, 'offer', { sdp: offer.sdp, type: offer.type });
    } catch (err) {
      console.warn('[WebRTC] Renegotiation error:', err);
    }
  }

  async startScreenShare(fallbackVideoTrack) {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('Screen sharing is not supported on this browser.');
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { cursor: 'always' },
      audio: false,
    });
    const screenTrack = stream.getVideoTracks()[0];
    if (!screenTrack) return null;

    this.screenStream = stream;
    this.localStatus.screenOn = true;
    this.setLocalVideoTrack(screenTrack);
    this._broadcastPresence();

    screenTrack.addEventListener('ended', () => {
      this.stopScreenShare(fallbackVideoTrack);
      this.onScreenShareEnded();
    });
    return stream;
  }

  stopScreenShare(fallbackVideoTrack) {
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }
    this.localStatus.screenOn = false;
    if (fallbackVideoTrack) {
      this.setLocalVideoTrack(fallbackVideoTrack);
    }
    this._broadcastPresence();
  }

  updateLocalStatus(patch) {
    this.localStatus = { ...this.localStatus, ...patch };
    this._broadcastPresence();
    this._emitParticipants();
  }

  /* ==========================================================================
     Peer Connection Lifecycle (Polite/Impolite Glare-Safe Negotiation)
     ========================================================================== */

  _ensurePeerConnection(remotePeerId, remoteInfo = {}) {
    if (remotePeerId === this.peerId) return null;
    if (this.peers.has(remotePeerId)) {
      const existing = this.peers.get(remotePeerId);
      existing.info = { ...existing.info, ...remoteInfo };
      this._emitParticipants();
      return existing.pc;
    }

    const pc = new RTCPeerConnection(this.iceConfig);
    const entry = {
      pc,
      info: { peerId: remotePeerId, ...remoteInfo },
      stream: new MediaStream(),
      pendingCandidates: [],
    };
    this.peers.set(remotePeerId, entry);

    // Attach current outbound tracks (canvas-masked video or active screen share + mic)
    const activeVideo = this.screenStream?.getVideoTracks()[0] || this.localStream?.getVideoTracks()[0];
    if (activeVideo) pc.addTrack(activeVideo, this.localStream);
    const activeAudio = this.localStream?.getAudioTracks()[0];
    if (activeAudio) pc.addTrack(activeAudio, this.localStream);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this._sendSignal(remotePeerId, 'ice', ev.candidate.toJSON());
      }
    };

    pc.ontrack = (ev) => {
      const remoteStream = ev.streams?.[0] || entry.stream;
      if (!ev.streams?.[0]) {
        entry.stream.addTrack(ev.track);
      }
      entry.stream = remoteStream;
      this.remoteStreams.set(remotePeerId, remoteStream);
      this.onRemoteStream({ peerId: remotePeerId, stream: remoteStream, info: entry.info });
    };

    pc.onconnectionstatechange = () => {
      const cs = pc.connectionState;
      if (cs === 'failed' || cs === 'disconnected') {
        this._setState('reconnecting', `Peer connection ${cs}`);
      } else if (cs === 'connected') {
        this._setState('connected', `Live (${this.peers.size + 1} in class)`);
      }
    };

    this._emitParticipants();
    return pc;
  }

  async _flushPendingCandidates(entry) {
    if (!entry?.pendingCandidates?.length || !entry.pc.remoteDescription) return;
    const queued = entry.pendingCandidates.splice(0, entry.pendingCandidates.length);
    for (const cand of queued) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (err) {
        console.warn('[WebRTC] Queued ICE candidate error:', err);
      }
    }
  }

  async _initiateOffer(remotePeerId, remoteInfo) {
    // Deterministic initiator avoids simultaneous offer glare
    if (this.peerId <= remotePeerId) return;
    const pc = this._ensurePeerConnection(remotePeerId, remoteInfo);
    if (!pc) return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this._sendSignal(remotePeerId, 'offer', { sdp: offer.sdp, type: offer.type });
    } catch (err) {
      console.warn('[WebRTC] Offer error:', err);
    }
  }

  async _handleIncomingSignal({ fromPeerId, fromUid, type, payload, senderInfo }) {
    if (!fromPeerId || fromPeerId === this.peerId) return;
    const pc = this._ensurePeerConnection(fromPeerId, senderInfo || { uid: fromUid });
    const entry = this.peers.get(fromPeerId);
    if (!pc || !entry) return;

    try {
      if (type === 'offer') {
        if (pc.signalingState !== 'stable') {
          await Promise.all([
            pc.setLocalDescription({ type: 'rollback' }),
            pc.setRemoteDescription(new RTCSessionDescription(payload)),
          ]);
        } else {
          await pc.setRemoteDescription(new RTCSessionDescription(payload));
        }
        await this._flushPendingCandidates(entry);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this._sendSignal(fromPeerId, 'answer', { sdp: answer.sdp, type: answer.type });
      } else if (type === 'answer') {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload));
          await this._flushPendingCandidates(entry);
        }
      } else if (type === 'ice') {
        if (payload) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(payload));
          } else {
            // Buffer early ICE candidates until SDP remoteDescription is applied
            entry.pendingCandidates.push(payload);
          }
        }
      } else if (type === 'bye') {
        this._removePeer(fromPeerId);
      }
    } catch (err) {
      console.warn(`[WebRTC] Signal "${type}" handling error:`, err);
    }
  }

  _removePeer(remotePeerId) {
    const entry = this.peers.get(remotePeerId);
    if (!entry) return;
    try { entry.pc.close(); } catch { /* ignore */ }
    this.peers.delete(remotePeerId);
    this.remoteStreams.delete(remotePeerId);
    this.onRemoteLeave(remotePeerId);
    this._emitParticipants();
  }

  _emitParticipants() {
    const list = [
      {
        peerId: this.peerId,
        uid: this.user.uid,
        name: this.user.name,
        role: this.user.role,
        self: true,
        ...this.localStatus,
      },
      ...Array.from(this.peers.values()).map((p) => ({
        peerId: p.info.peerId || '',
        uid: p.info.uid || '',
        name: p.info.name || 'Student',
        role: p.info.role || 'student',
        self: false,
        camOn: p.info.camOn ?? true,
        micOn: p.info.micOn ?? false,
        maskOn: p.info.maskOn ?? true,
        screenOn: p.info.screenOn ?? false,
      })),
    ];
    this.onParticipantsChange(list);
  }

  /* ==========================================================================
     Adapter 1: BroadcastChannel (Zero-server cross-tab live WebRTC testing)
     ========================================================================== */

  _joinViaBroadcastChannel() {
    this._bc = new BroadcastChannel(`lcs_rtc_${this.classId}`);
    this._bc.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.fromPeerId === this.peerId) return;

      if (msg.kind === 'presence') {
        const alreadyKnown = this.peers.has(msg.fromPeerId);
        this._ensurePeerConnection(msg.fromPeerId, msg.info);
        if (!alreadyKnown) {
          this._broadcastPresence();
          this._initiateOffer(msg.fromPeerId, msg.info);
        }
      } else if (msg.kind === 'signal' && msg.toPeerId === this.peerId) {
        this._handleIncomingSignal(msg);
      } else if (msg.kind === 'leave') {
        this._removePeer(msg.fromPeerId);
      }
    };
    this._broadcastPresence();
  }

  /* ==========================================================================
     Adapter 2: Firebase Firestore Signaling (Multi-device Android <-> Desktop)
     ========================================================================== */

  async _joinViaFirestore({ db, fs }) {
    this._fb = { db, fs };
    await this._broadcastPresence();

    // Listen to room peers
    const peersRef = fs.collection(db, 'classes', this.classId, 'peers');
    const unsubPeers = fs.onSnapshot(peersRef, (snap) => {
      const activeIds = new Set();
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const pid = docSnap.id;
        activeIds.add(pid);
        if (pid === this.peerId) return;
        const already = this.peers.has(pid);
        this._ensurePeerConnection(pid, data);
        if (!already) {
          this._initiateOffer(pid, data);
        }
      });
      for (const pid of this.peers.keys()) {
        if (!activeIds.has(pid)) this._removePeer(pid);
      }
    });
    this._unsubs.push(unsubPeers);

    // Listen to signals addressed to this peer (filtered by toUid too so Firestore rules verify statically)
    const sigQ = fs.query(
      fs.collection(db, 'classes', this.classId, 'signals'),
      fs.where('toPeerId', '==', this.peerId),
      fs.where('toUid', '==', this.user.uid)
    );
    const unsubSig = fs.onSnapshot(sigQ, (snap) => {
      snap.docChanges().forEach(async (change) => {
        if (change.type !== 'added') return;
        const data = change.doc.data();
        await this._handleIncomingSignal({
          fromPeerId: data.fromPeerId,
          fromUid: data.fromUid,
          type: data.type,
          payload: data.payload,
          senderInfo: data.senderInfo,
        });
        fs.deleteDoc(change.doc.ref).catch(() => {});
      });
    });
    this._unsubs.push(unsubSig);

    // Presence heartbeat
    this._heartbeatTimer = setInterval(() => this._broadcastPresence(), 20000);
  }

  /* ==========================================================================
     Adapter 3: Standalone WebSocket Signaling Server (`server/signaling-server.js`)
     ========================================================================== */

  _joinViaWebSocket(wsUrl) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this._ws = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({
          kind: 'join',
          classId: this.classId,
          joinToken: this.joinToken,
          peerId: this.peerId,
          info: this._myInfo(),
        }));
        resolve();
      };

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.kind === 'peer-joined' || msg.kind === 'presence') {
          if (msg.peerId === this.peerId) return;
          const already = this.peers.has(msg.peerId);
          this._ensurePeerConnection(msg.peerId, msg.info);
          if (!already) this._initiateOffer(msg.peerId, msg.info);
        } else if (msg.kind === 'peers') {
          (msg.peers || []).forEach((p) => {
            if (p.peerId !== this.peerId) {
              this._ensurePeerConnection(p.peerId, p.info);
              this._initiateOffer(p.peerId, p.info);
            }
          });
        } else if (msg.kind === 'signal') {
          this._handleIncomingSignal(msg);
        } else if (msg.kind === 'peer-left') {
          this._removePeer(msg.peerId);
        }
      };

      ws.onerror = () => reject(new Error('WebSocket signaling server unreachable.'));
      ws.onclose = () => {
        if (this.state !== 'closed') {
          this._setState('reconnecting', 'Signaling disconnected');
        }
      };
    });
  }

  _myInfo() {
    return {
      peerId: this.peerId,
      uid: this.user.uid,
      name: this.user.name,
      role: this.user.role,
      ...this.localStatus,
      lastSeen: Date.now(),
    };
  }

  async _broadcastPresence() {
    const info = this._myInfo();
    if (this.signalingMode === 'broadcast-channel' && this._bc) {
      this._bc.postMessage({ kind: 'presence', fromPeerId: this.peerId, info });
    } else if (this.signalingMode === 'firestore' && this._fb) {
      const { db, fs } = this._fb;
      fs.setDoc(fs.doc(db, 'classes', this.classId, 'peers', this.peerId), info, { merge: true }).catch(() => {});
    } else if (this.signalingMode === 'websocket' && this._ws?.readyState === 1) {
      this._ws.send(JSON.stringify({ kind: 'presence', classId: this.classId, peerId: this.peerId, info }));
    }
  }

  async _sendSignal(toPeerId, type, payload) {
    const packet = {
      kind: 'signal',
      classId: this.classId,
      fromPeerId: this.peerId,
      fromUid: this.user.uid,
      toPeerId,
      type,
      payload,
      senderInfo: this._myInfo(),
      createdAt: Date.now(),
    };
    if (this.signalingMode === 'broadcast-channel' && this._bc) {
      this._bc.postMessage(packet);
    } else if (this.signalingMode === 'firestore' && this._fb) {
      const { db, fs } = this._fb;
      const toUid = this.peers.get(toPeerId)?.info?.uid;
      if (!toUid) return;
      const id = `${this.peerId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await fs.setDoc(fs.doc(db, 'classes', this.classId, 'signals', id), {
        ...packet,
        toUid,
      }).catch(() => {});
    } else if (this.signalingMode === 'websocket' && this._ws?.readyState === 1) {
      this._ws.send(JSON.stringify(packet));
    }
  }

  async leave() {
    this._setState('closed', 'Left classroom');
    clearInterval(this._heartbeatTimer);

    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }

    if (this.signalingMode === 'broadcast-channel' && this._bc) {
      this._bc.postMessage({ kind: 'leave', fromPeerId: this.peerId });
      this._bc.close();
      this._bc = null;
    }

    if (this.signalingMode === 'firestore' && this._fb) {
      const { db, fs } = this._fb;
      await fs.deleteDoc(fs.doc(db, 'classes', this.classId, 'peers', this.peerId)).catch(() => {});
    }

    if (this._ws) {
      try { this._ws.close(); } catch { /* ignore */ }
      this._ws = null;
    }

    this._unsubs.forEach((u) => { try { u(); } catch { /* ignore */ } });
    this._unsubs = [];

    for (const pid of Array.from(this.peers.keys())) {
      this._removePeer(pid);
    }
  }
}
