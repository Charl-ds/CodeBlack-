'use strict';
/* ============================================================================
   SHADOW ECLIPSE v8.0 — DYNAMIC-READY SCOREBOARD SYSTEM
   (scoreboard.js)
   - Works 100% offline locally via localStorage (shadow_eclipse_scoreboard_v1)
   - Clean Server Adapter API so you can later plug in a REST / Firebase /
     WebSocket endpoint to make the leaderboard live & global!
   - Tracks Trials, 2D Survival, Savage Mode, 3D Survival & Multiplayer
   ============================================================================ */
(function () {
  window.SE = window.SE || {};
  const SB_KEY = 'shadow_eclipse_scoreboard_v1';
  const CFG_KEY = 'shadow_eclipse_scoreboard_cfg_v1';

  let entries = loadEntries();
  let serverCfg = loadCfg();

  function loadEntries() {
    try {
      const raw = localStorage.getItem(SB_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function loadCfg() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      return raw ? JSON.parse(raw) : { endpoint: '', apiKey: '', playerName: 'ShadowWarrior', autoSync: false };
    } catch (e) { return { endpoint: '', apiKey: '', playerName: 'ShadowWarrior', autoSync: false }; }
  }

  function saveEntries() {
    try { localStorage.setItem(SB_KEY, JSON.stringify(entries.slice(0, 120))); } catch (e) {}
  }

  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(serverCfg)); } catch (e) {}
  }

  function record(entry) {
    const clean = {
      id: 'sb_' + Date.now() + '_' + Math.floor(Math.random() * 9999),
      player: (entry.player || serverCfg.playerName || 'ShadowWarrior').slice(0, 24),
      mode: entry.mode || 'SURVIVAL', // CAMPAIGN | SURVIVAL | SAVAGE | 3D | MULTIPLAYER
      hero: entry.hero || (SE.save && SE.save.selectedId) || 'kuro',
      score: Math.max(0, Math.round(Number(entry.score) || 0)),
      kos: Math.max(0, Math.round(Number(entry.kos) || 0)),
      stage: String(entry.stage || 'Lv 1'),
      won: Boolean(entry.won),
      ts: Date.now()
    };
    entries.push(clean);
    entries.sort((a, b) => b.score - a.score || b.kos - a.kos || b.ts - a.ts);
    if (entries.length > 120) entries.length = 120;
    saveEntries();

    if (serverCfg.autoSync && serverCfg.endpoint) {
      pushToServer(clean).catch(() => {});
    }
    return clean;
  }

  async function pushToServer(entry) {
    if (!serverCfg.endpoint) return { ok: false, reason: 'No server endpoint configured' };
    const headers = { 'Content-Type': 'application/json' };
    if (serverCfg.apiKey) headers['Authorization'] = 'Bearer ' + serverCfg.apiKey;
    const res = await fetch(serverCfg.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(entry)
    });
    return { ok: res.ok, status: res.status };
  }

  async function fetchGlobal() {
    if (!serverCfg.endpoint) return { ok: false, reason: 'Set a Server URL first', entries };
    const headers = {};
    if (serverCfg.apiKey) headers['Authorization'] = 'Bearer ' + serverCfg.apiKey;
    const res = await fetch(serverCfg.endpoint, { method: 'GET', headers });
    if (!res.ok) return { ok: false, reason: 'HTTP ' + res.status, entries };
    const data = await res.json();
    const list = Array.isArray(data) ? data : (Array.isArray(data.entries) ? data.entries : []);
    return { ok: true, entries: list };
  }

  function getFiltered(mode) {
    const list = (!mode || mode === 'ALL') ? entries : entries.filter(e => e.mode === mode);
    return list.slice(0, 50);
  }

  function renderInto(containerEl, modeFilter) {
    if (!containerEl) return;
    const rows = getFiltered(modeFilter);
    if (!rows.length) {
      containerEl.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:0.82rem;">No matches recorded for <b>${modeFilter || 'ALL'}</b> yet. Finish a Trial, Survival, Savage, or Multiplayer match to post a score!</div>`;
      return;
    }
    const modeColor = { SAVAGE: '#f43f5e', CAMPAIGN: '#fbbf24', SURVIVAL: '#22d3ee', '3D': '#a855f7', MULTIPLAYER: '#4ade80' };
    containerEl.innerHTML = `
      <table style="width:100%;border-collapse:collapse;font-size:0.78rem;">
        <thead>
          <tr style="color:#94a3b8;border-bottom:1px solid rgba(255,255,255,0.12);text-align:left;">
            <th style="padding:6px 4px;">#</th>
            <th style="padding:6px 4px;">Player</th>
            <th style="padding:6px 4px;">Mode</th>
            <th style="padding:6px 4px;">Hero</th>
            <th style="padding:6px 4px;">Stage</th>
            <th style="padding:6px 4px;">KOs</th>
            <th style="padding:6px 4px;text-align:right;">Score</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => `
            <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
              <td style="padding:6px 4px;font-weight:800;color:${i < 3 ? '#fde047' : '#cbd5e1'};">${i + 1}</td>
              <td style="padding:6px 4px;font-weight:700;color:#fff;">${r.player}${r.won ? ' 👑' : ''}</td>
              <td style="padding:6px 4px;"><span style="padding:2px 6px;border-radius:6px;font-size:0.68rem;font-weight:800;background:rgba(255,255,255,0.08);color:${modeColor[r.mode] || '#fff'};">${r.mode}</span></td>
              <td style="padding:6px 4px;text-transform:capitalize;color:#e2e8f0;">${r.hero}</td>
              <td style="padding:6px 4px;color:#94a3b8;">${r.stage}</td>
              <td style="padding:6px 4px;color:#38bdf8;font-weight:700;">${r.kos}</td>
              <td style="padding:6px 4px;text-align:right;font-weight:900;color:#fde047;">${r.score.toLocaleString()}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  SE.Scoreboard = {
    record,
    getEntries: getFiltered,
    getConfig: () => ({ ...serverCfg }),
    configureServer(cfg) {
      serverCfg = { ...serverCfg, ...(cfg || {}) };
      saveCfg();
      return serverCfg;
    },
    pushToServer,
    fetchGlobal,
    renderInto,
    clearLocal() { entries = []; saveEntries(); },
    exportJSON() { return JSON.stringify({ version: 1, entries }, null, 2); }
  };
})();
