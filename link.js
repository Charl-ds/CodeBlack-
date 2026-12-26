'use strict';
/* v13: lobby multiplayer with QR invite / QR scan. Uses the WebRTC engine in multiplayer.js.
   Only the few values needed to rebuild the connection are put in the QR, so it stays small. */
(function () {
  const MP = SE.Multiplayer;
  const $ = id => document.getElementById(id);
  const b64 = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const heroNow = () => (SE.save && SE.save.selectedId) || 'kuro';

  /* full code (from multiplayer.js) <-> short code */
  function shrink(full) {
    const o = JSON.parse(decodeURIComponent(escape(atob(full))));
    const g = k => (o.sdp.match(new RegExp('a=' + k + ':(.*)')) || [])[1].trim();
    const cands = o.sdp.split(/\r?\n/).filter(l => l.startsWith('a=candidate:') && / udp /i.test(l))
      .map(l => l.split(' ')).map(p => [p[4], +p[5], p[7][0]]).slice(0, 6);
    return b64(JSON.stringify([o.type[0], g('ice-ufrag'), g('ice-pwd'), g('fingerprint').split(' ')[1].replace(/:/g, ''), cands, o.charId]));
  }
  function grow(short) {
    const [t, ufrag, pwd, fp, cands, charId] = JSON.parse(unb64(short));
    const type = t === 'o' ? 'offer' : 'answer';
    const kind = { h: 'host', s: 'srflx', r: 'relay', p: 'prflx' };
    const sdp = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
      'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, 'a=fingerprint:sha-256 ' + fp.match(/../g).join(':'),
      'a=setup:' + (type === 'offer' ? 'actpass' : 'active'), 'a=mid:0', 'a=sctp-port:5000']
      .concat(cands.map((c, i) => `a=candidate:${i + 1} 1 udp ${2130706431 - i} ${c[0]} ${c[1]} typ ${kind[c[2]] || 'host'}${c[2] === 'h' ? '' : ' raddr 0.0.0.0 rport 9'}`)).join('\r\n') + '\r\n';
    return btoa(unescape(encodeURIComponent(JSON.stringify({ sdp, type, charId }))));
  }
  const codeFrom = text => { const m = String(text).match(/[#&]([ja])=([\w-]+)/); return m ? { kind: m[1], code: m[2] } : null; };
  const linkFor = (kind, code) => (/^https?:/.test(location.protocol) ? location.origin + location.pathname : 'https://shadow-eclipse.invalid/') + '#' + kind + '=' + code;

  let scanStream = null;
  function panel(html) {
    let o = $('xLink');
    if (!o) { o = document.createElement('div'); o.id = 'xLink'; document.body.appendChild(o); }
    stopScan();
    o.innerHTML = '<div class="xl-box">' + html + '<button class="xl-x">Close</button></div>';
    o.classList.add('on');
    o.querySelector('.xl-x').onclick = close;
    return o;
  }
  function close() { stopScan(); const o = $('xLink'); if (o) o.classList.remove('on'); }
  function stopScan() { if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; } }
  const say = t => { const s = $('xlMsg'); if (s) s.textContent = t; };

  function menu() {
    const o = panel(`<h3>🌐 Multiplayer</h3>
      <p>Play a friend on the same Wi-Fi or over the internet.</p>
      <div class="xl-row"><button data-a="host">📱 Host: show QR</button><button data-a="join">📷 Join: scan QR</button></div>
      <div class="xl-row"><button data-a="local">⚡ Same phone / keyboard 2P</button></div><p id="xlMsg"></p>`);
    o.querySelector('[data-a=host]').onclick = host;
    o.querySelector('[data-a=join]').onclick = () => scanner('j');
    o.querySelector('[data-a=local]').onclick = () => { close(); $('btnOpenMP').click(); };
  }

  function showQR(title, kind, code, extra) {
    const url = linkFor(kind, code);
    const o = panel(`<h3>${title}</h3><canvas id="xlQR"></canvas><p id="xlMsg">${extra}</p>
      <div class="xl-row"><button data-a="copy">📋 Copy link</button>${kind === 'j' ? '<button data-a="scan">📷 Scan friend\'s reply</button><button data-a="paste">⌨ Paste reply</button>' : ''}</div>`);
    SEQR($('xlQR'), url);
    o.querySelector('[data-a=copy]').onclick = () => navigator.clipboard.writeText(url).then(() => say('Copied. Send it to your friend.'), () => window.prompt('Copy this link', url));
    const sc = o.querySelector('[data-a=scan]'); if (sc) sc.onclick = () => scanner('a');
    const pa = o.querySelector('[data-a=paste]'); if (pa) pa.onclick = () => use(window.prompt("Paste your friend's reply link") || '');
  }

  async function host() {
    panel('<h3>Making your invite…</h3><p id="xlMsg"></p>');
    try {
      MP.disconnect();
      const full = await MP.createWebRTCOffer();
      showQR('1. Friend scans this', 'j', shrink(full), 'Then scan the reply QR that appears on their phone.');
    } catch (e) { say('Could not create an invite: ' + e.message); }
  }

  async function join(code) {
    panel('<h3>Joining…</h3><p id="xlMsg"></p>');
    try {
      const full = await MP.acceptWebRTCOffer(grow(code));
      showQR('2. Host scans this reply', 'a', shrink(full), 'The fight starts when the host scans it.');
    } catch (e) { say('That invite did not work: ' + e.message); }
  }

  async function finish(code) {
    try {
      await MP.completeWebRTCAnswer(grow(code));
      panel('<h3>Connecting…</h3><p id="xlMsg">If nothing happens in 20 seconds, both join the same Wi-Fi and try again.</p>');
      return true;
    } catch (e) { say('Reply did not match this invite: ' + e.message); return false; }
  }

  function use(text) {
    const c = codeFrom(text);
    if (!c) { say('That is not a game QR or link.'); return false; }
    if (c.kind === 'j') join(c.code); else finish(c.code);
    return true;
  }

  async function scanner(want) {
    const o = panel(`<h3>Point the camera at the QR</h3><video id="xlCam" playsinline muted></video><p id="xlMsg"></p>
      <div class="xl-row"><button data-a="paste">⌨ Paste link instead</button></div>`);
    o.querySelector('[data-a=paste]').onclick = () => use(window.prompt('Paste the link') || '');
    if (!('BarcodeDetector' in window)) {
      say(want === 'j' ? "This browser can't scan inside the game. Open your phone's camera app and scan the host's QR; it opens the game."
        : "This browser can't scan inside the game. Scan the reply with your camera app (keep this tab open), or paste the reply link.");
      return;
    }
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = $('xlCam'); v.srcObject = scanStream; await v.play();
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!scanStream) return;
        const found = await det.detect(v).catch(() => []);
        if (found.length && codeFrom(found[0].rawValue)) { use(found[0].rawValue); return; }
        setTimeout(tick, 250);
      };
      tick();
    } catch (e) { say('Camera not available (' + e.message + '). Allow camera access, or paste the link.'); }
  }

  /* A link opened by the phone's camera app: join, or hand a reply to the host tab */
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('se_qr_link') : null;
  if (bc) bc.onmessage = async e => {
    if (e.data && e.data.answer && MP.mode === 'webrtc_host' && await finish(e.data.answer)) bc.postMessage({ taken: true });
    if (e.data && e.data.taken && $('xlMsg')) say('Sent to the host game. Go back to that tab.');
  };
  const boot = codeFrom(location.hash);
  if (boot) {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => {
      if (boot.kind === 'j') join(boot.code);
      else { panel('<h3>Reply received</h3><p id="xlMsg">Keep your host game tab open. Sending…</p>'); if (bc) bc.postMessage({ answer: boot.code }); }
    }, 600);
  }

  /* start the fight once the data channel opens */
  const wire = MP._wireDataChannel;
  MP._wireDataChannel = function (peer) {
    const out = wire.apply(this, arguments);
    peer.dc.addEventListener('open', () => {
      close();
      $('modalMP') && $('modalMP').classList.remove('open');
      if (Game.mode !== 'MULTIPLAYER') SE.Engine.startMultiplayerMatch({ mode: 'webrtc', peerCharId: peer.charId || 'akane', mapId: 'ice' });
    });
    return out;
  };

  SE.Link = { menu, shrink, grow, codeFrom };
  const host_ = document.querySelector('.hero-quick-actions');
  if (host_) {
    const b = document.createElement('button');
    b.className = 'btn-soft-cyan'; b.id = 'btnLobbyMP'; b.textContent = '🌐 Multiplayer QR'; b.onclick = menu;
    host_.appendChild(b);
  }
})();
