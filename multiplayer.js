'use strict';
/* ============================================================================
   SHADOW ECLIPSE v8.0 — SERVERLESS MULTIPLAYER ENGINE (P2P / LAN / LOCAL)
   (multiplayer.js)
   Supports 3 true zero-server multiplayer methods in any browser:
     1. SAME-DEVICE 2P LOCAL (0ms ping): P1 (WASD+J/K/L/U/I/O) vs P2 (Arrows+Numpad/N,M)
     2. SAME-BROWSER MULTI-TAB (BroadcastChannel): 1-click instant room across tabs
     3. SERVERLESS P2P WebRTC (Wi-Fi / LAN & Long-Range Internet, ZERO game server!):
        - Uses RTCPeerConnection + RTCDataChannel with public STUN servers
        - Same Wi-Fi/LAN devices auto-route via local host ICE candidates (~1-5ms ping)
        - Long-range Internet devices connect directly peer-to-peer via STUN NAT traversal
        - Copy-paste compact Offer/Answer room codes (no signaling server needed!)
        - Supports Multi-Peer Host Star Lobby (host can accept multiple peer connections)
   ============================================================================ */
(function () {
  window.SE = window.SE || {};

  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  const MP = SE.Multiplayer = {
    active: false,
    mode: 'none', // 'local2p' | 'tab' | 'webrtc_host' | 'webrtc_guest'
    role: 'none', // 'host' | 'guest'
    peers: [],    // [{ id, pc, dc, ready, state }]
    bc: null,
    roomCode: '',
    remoteStates: {}, // peerId -> { x, y, vx, vy, facing, state, hp, maxHp, meter, transformed, tfStage, charId, moveKey }
    p2Keys: {},
    pingMs: 0,
    _lastPingSent: 0,
    _syncTick: 0,
    onStatusChange: null,

    _emitStatus(msg) {
      if (typeof this.onStatusChange === 'function') this.onStatusChange(msg);
    },

    /* ---- 1. SAME-DEVICE 2P LOCAL (0ms PING) ---- */
    startLocal2P(p2CharId, mapId) {
      this.disconnect();
      this.active = true;
      this.mode = 'local2p';
      this.role = 'host';
      this.pingMs = 0;
      this._emitStatus('Local 2P Active (0ms Ping) — P1: WASD+J/K/L • P2: Arrows+N/M/,/.');
      if (SE.Engine && SE.Engine.startMultiplayerMatch) {
        SE.Engine.startMultiplayerMatch({ mode: 'local2p', peerCharId: p2CharId || 'akane', mapId });
      }
    },

    /* ---- 2. SAME-BROWSER MULTI-TAB (BroadcastChannel) ---- */
    startTabRoom(roomName, isHost) {
      this.disconnect();
      if (typeof BroadcastChannel === 'undefined') {
        this._emitStatus('BroadcastChannel not supported in this browser.');
        return false;
      }
      this.active = true;
      this.mode = 'tab';
      this.role = isHost ? 'host' : 'guest';
      this.roomCode = (roomName || 'SE-ROOM-1').trim().toUpperCase();
      this.bc = new BroadcastChannel('shadow_eclipse_mp_' + this.roomCode);
      this.bc.onmessage = (ev) => this._handleMessage('tab_peer', ev.data);
      this.bc.postMessage({ type: 'hello', role: this.role, charId: (SE.save && SE.save.selectedId) || 'kuro' });
      this._emitStatus(`Multi-Tab Room "${this.roomCode}" Ready (${this.role.toUpperCase()})`);
      return true;
    },

    /* ---- 3. ZERO-SERVER WebRTC P2P (Wi-Fi LAN + Long-Range Internet) ---- */
    async createWebRTCOffer() {
      this.mode = 'webrtc_host';
      this.role = 'host';
      this.active = true;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const peerId = 'peer_' + (this.peers.length + 1);
      const dc = pc.createDataChannel('se_sync', { ordered: false, maxRetransmits: 0 });
      const peerObj = { id: peerId, pc, dc, ready: false };
      this._wireDataChannel(peerObj);
      this.peers.push(peerObj);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this._waitIceComplete(pc);

      const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
        sdp: pc.localDescription.sdp,
        type: pc.localDescription.type,
        charId: (SE.save && SE.save.selectedId) || 'kuro'
      }))));
      this._emitStatus(`Offer ready for ${peerId}. Send code to friend & paste their Answer!`);
      return payload;
    },

    async acceptWebRTCOffer(offerCode) {
      this.disconnect();
      this.mode = 'webrtc_guest';
      this.role = 'guest';
      this.active = true;

      const parsed = JSON.parse(decodeURIComponent(escape(atob(offerCode.trim()))));
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const peerObj = { id: 'host', pc, dc: null, ready: false, charId: parsed.charId || 'kuro' };
      pc.ondatachannel = (ev) => {
        peerObj.dc = ev.channel;
        this._wireDataChannel(peerObj);
      };
      this.peers.push(peerObj);

      await pc.setRemoteDescription({ type: parsed.type, sdp: parsed.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this._waitIceComplete(pc);

      const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
        sdp: pc.localDescription.sdp,
        type: pc.localDescription.type,
        charId: (SE.save && SE.save.selectedId) || 'akane'
      }))));
      this._emitStatus('Answer code generated! Send back to Host to link P2P.');
      return payload;
    },

    async completeWebRTCAnswer(answerCode) {
      const peerObj = this.peers[this.peers.length - 1];
      if (!peerObj || !peerObj.pc) throw new Error('Create an Offer first');
      const parsed = JSON.parse(decodeURIComponent(escape(atob(answerCode.trim()))));
      peerObj.charId = parsed.charId || 'akane';
      await peerObj.pc.setRemoteDescription({ type: parsed.type, sdp: parsed.sdp });
      this._emitStatus('Linking direct P2P channel...');
    },

    _waitIceComplete(pc) {
      return new Promise((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const done = () => {
          if (pc.iceGatheringState === 'complete') {
            pc.removeEventListener('icegatheringstatechange', done);
            resolve();
          }
        };
        pc.addEventListener('icegatheringstatechange', done);
        setTimeout(resolve, 2500); // fallback timeout so UI never hangs
      });
    },

    _wireDataChannel(peerObj) {
      const dc = peerObj.dc;
      dc.onopen = () => {
        peerObj.ready = true;
        this._emitStatus(`Connected P2P (${peerObj.id})! Ready to Fight!`);
        this._sendToPeer(peerObj, { type: 'hello', role: this.role, charId: (SE.save && SE.save.selectedId) || 'kuro' });
        if (SE.Engine && SE.Engine.startMultiplayerMatch && Game.mode !== 'MULTIPLAYER') {
          SE.Engine.startMultiplayerMatch({ mode: this.mode, peerCharId: peerObj.charId || 'akane', mapId: 'mountains' });
        }
      };
      dc.onclose = () => {
        peerObj.ready = false;
        this._emitStatus(`Peer ${peerObj.id} disconnected.`);
      };
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this._handleMessage(peerObj.id, msg);
        } catch (e) {}
      };
    },

    _sendToPeer(peerObj, msg) {
      if (peerObj && peerObj.dc && peerObj.dc.readyState === 'open') {
        try { peerObj.dc.send(JSON.stringify(msg)); } catch (e) {}
      }
    },

    broadcast(msg) {
      if (this.mode === 'tab' && this.bc) {
        try { this.bc.postMessage(msg); } catch (e) {}
      } else {
        for (let i = 0; i < this.peers.length; i++) this._sendToPeer(this.peers[i], msg);
      }
    },

    _handleMessage(peerId, msg) {
      if (!msg || !msg.type) return;
      if (msg.type === 'hello') {
        this.remoteStates[peerId] = this.remoteStates[peerId] || {};
        this.remoteStates[peerId].charId = msg.charId || 'akane';
        if (this.mode === 'tab' && SE.Engine && SE.Engine.startMultiplayerMatch && Game.mode !== 'MULTIPLAYER') {
          SE.Engine.startMultiplayerMatch({ mode: 'tab', peerCharId: msg.charId || 'akane' });
        }
      } else if (msg.type === 'state') {
        this.remoteStates[peerId] = msg.s;
      } else if (msg.type === 'ping') {
        this.broadcast({ type: 'pong', t: msg.t });
      } else if (msg.type === 'pong') {
        this.pingMs = Math.max(1, Math.round((performance.now() - msg.t) * 0.5));
      } else if (msg.type === 'hit') {
        if (Game.p1 && Game.mode === 'MULTIPLAYER' && msg.dmg > 0) {
          Game.p1.hp = Math.max(0, Game.p1.hp - msg.dmg);
          Game.p1.flashFrames = 6;
          if (typeof spawnText === 'function') spawnText(Game.p1.x, Game.p1.y - 120, `-${msg.dmg}`, '#fb7185', 18);
        }
      }
    },

    // Called every simulation tick when Game.mode === 'MULTIPLAYER'
    stepSync(p1, enemies) {
      if (!this.active || !p1) return;
      if (this.mode === 'local2p') {
        // Drive P2 directly from keyboard P2 bindings!
        const p2 = enemies && enemies[0];
        if (!p2 || p2.state === 'KO') return;
        const k = this.p2Keys;
        const mL = k.ArrowLeft, mR = k.ArrowRight;
        if (p2.state !== 'ATTACK' && p2.state !== 'DASH' && p2.state !== 'HITSTUN') {
          if (mL) { p2.vx = -6.2 * p2.getCadenceScale(); p2.facing = -1; if (p2.grounded) p2.state = 'WALK'; }
          else if (mR) { p2.vx = 6.2 * p2.getCadenceScale(); p2.facing = 1; if (p2.grounded) p2.state = 'WALK'; }
          else if (p2.grounded) { p2.vx *= 0.72; p2.state = 'IDLE'; }
        }
        if (k._jumpTap) { k._jumpTap = false; if (typeof executeUnlimitedJump === 'function') executeUnlimitedJump(p2, mL, mR); }
        if (k._atkTap)  { k._atkTap = false; if (typeof startBasicAttack === 'function') startBasicAttack(p2, p2.grounded ? 'light1' : 'air'); }
        if (k._dashTap) { k._dashTap = false; if (p2.cds.dash <= 0 && typeof trigger2xDash === 'function') trigger2xDash(p2, mL, mR); }
        if (k._s1Tap)   { k._s1Tap = false; if (typeof castHeroSkill === 'function') castHeroSkill(p2, 's1'); }
        if (k._s2Tap)   { k._s2Tap = false; if (typeof castHeroSkill === 'function') castHeroSkill(p2, 's2'); }
        if (k._s3Tap)   { k._s3Tap = false; if (typeof castHeroSkill === 'function') castHeroSkill(p2, 's3'); }
        if (k._tfTap)   { k._tfTap = false; if (p2.meter >= 100 && !p2.transformed && typeof triggerTransformationField === 'function') triggerTransformationField(p2); }
        return;
      }

      // Networked P2P / Tab sync at 30Hz
      this._syncTick++;
      if (this._syncTick % 2 === 0) {
        this.broadcast({
          type: 'state',
          s: {
            x: Math.round(p1.x), y: Math.round(p1.y),
            vx: Number(p1.vx.toFixed(2)), vy: Number(p1.vy.toFixed(2)),
            facing: p1.facing, state: p1.state,
            hp: Math.round(p1.hp), maxHp: Math.round(p1.maxHp),
            meter: Math.round(p1.meter), transformed: p1.transformed, tfStage: p1.tfStage || 0,
            charId: p1.char.id, moveKey: p1.moveKey || null
          }
        });
      }
      if (this._syncTick % 90 === 0) {
        this.broadcast({ type: 'ping', t: performance.now() });
      }

      // Smoothly interpolate remote peer fighter(s)
      const peerIds = Object.keys(this.remoteStates);
      for (let i = 0; i < peerIds.length && enemies && i < enemies.length; i++) {
        const rs = this.remoteStates[peerIds[i]];
        const rf = enemies[i];
        if (!rs || !rf) continue;
        rf.x += (rs.x - rf.x) * 0.45;
        rf.y += (rs.y - rf.y) * 0.45;
        rf.vx = rs.vx || 0;
        rf.vy = rs.vy || 0;
        rf.facing = rs.facing || rf.facing;
        rf.state = rs.state || 'IDLE';
        rf.hp = Math.min(rf.maxHp, rs.hp != null ? rs.hp : rf.hp);
        rf.meter = rs.meter != null ? rs.meter : rf.meter;
        rf.transformed = Boolean(rs.transformed);
        rf.tfStage = rs.tfStage || 0;
      }
    },

    disconnect() {
      this.active = false;
      this.mode = 'none';
      this.role = 'none';
      this.remoteStates = {};
      if (this.bc) { try { this.bc.close(); } catch (e) {} this.bc = null; }
      for (let i = 0; i < this.peers.length; i++) {
        try { if (this.peers[i].dc) this.peers[i].dc.close(); } catch (e) {}
        try { if (this.peers[i].pc) this.peers[i].pc.close(); } catch (e) {}
      }
      this.peers = [];
    }
  };

  // Capture P2 keyboard bindings for Local 2P (Arrows + N/M/,/./Slash/ShiftRight)
  window.addEventListener('keydown', (e) => {
    if (!MP.active || MP.mode !== 'local2p') return;
    MP.p2Keys[e.code] = true;
    if (e.code === 'ArrowUp') MP.p2Keys._jumpTap = true;
    if (e.code === 'KeyN' || e.code === 'Numpad1') MP.p2Keys._atkTap = true;
    if (e.code === 'KeyM' || e.code === 'Numpad2') MP.p2Keys._s1Tap = true;
    if (e.code === 'Comma' || e.code === 'Numpad3') MP.p2Keys._s2Tap = true;
    if (e.code === 'Period' || e.code === 'Numpad4') MP.p2Keys._s3Tap = true;
    if (e.code === 'Slash' || e.code === 'Numpad0') MP.p2Keys._dashTap = true;
    if (e.code === 'ShiftRight' || e.code === 'Numpad5') MP.p2Keys._tfTap = true;
  });
  window.addEventListener('keyup', (e) => {
    if (MP.p2Keys) MP.p2Keys[e.code] = false;
  });
})();
