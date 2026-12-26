'use strict';
/* ============================================================================
   SHADOW ECLIPSE v8.0 — ADAPTIVE LEARNING BOT AI FOR TRIALS AI-UP MODE
   (bot_learning_ai.js)
   - Learns across Trials matches and persists weights in localStorage
   - Tracks player habits: jump/air time, dash spam, skill spam, aggression
   - Evolves tactical weights & AI Generation so higher Trials become smarter
   - Zero-allocation O(1) decision hooks safe for 4GB RAM mobile browsers
   ============================================================================ */
(function () {
  window.SE = window.SE || {};
  const AI_KEY = 'shadow_eclipse_bot_ai_v1';

  const DEFAULT_BRAIN = {
    version: 1,
    enabled: true,
    generation: 1,
    matchesAnalyzed: 0,
    botWins: 0,
    playerWins: 0,
    // Learned tactical weights [0.10 .. 0.95]
    weights: {
      antiAir: 0.42,      // Likelihood to jump / double-jump / air-attack elevated players
      dashPunish: 0.35,   // Likelihood to counter-dash or punish player dashes
      parrySense: 0.24,   // Learned parry / guard timing vs player skills & combos
      skillTiming: 0.36,  // Smart skill selection & spacing
      aggression: 0.45,   // Pressure vs disengage balance
      comboExtend: 0.48   // Follow-up combo chaining
    },
    // Rolling player habit profile [0..1]
    playerHabits: {
      airRate: 0.25,
      dashRate: 0.25,
      skillRate: 0.25,
      aggressionRate: 0.35
    }
  };

  let brain = loadBrain();
  let matchTelemetry = null;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function loadBrain() {
    try {
      const raw = localStorage.getItem(AI_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_BRAIN));
      const p = JSON.parse(raw);
      return {
        ...JSON.parse(JSON.stringify(DEFAULT_BRAIN)),
        ...p,
        weights: { ...DEFAULT_BRAIN.weights, ...(p.weights || {}) },
        playerHabits: { ...DEFAULT_BRAIN.playerHabits, ...(p.playerHabits || {}) }
      };
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULT_BRAIN));
    }
  }

  function saveBrain() {
    try { localStorage.setItem(AI_KEY, JSON.stringify(brain)); } catch (e) {}
  }

  function startMatchTelemetry(trialLv) {
    matchTelemetry = {
      trialLv: trialLv || 1,
      ticks: 0,
      playerAirTicks: 0,
      playerDashCount: 0,
      playerSkillCount: 0,
      playerAtkTicks: 0,
      lastP1State: ''
    };
  }

  function observeFrame(p1, ai) {
    if (!brain.enabled || !matchTelemetry || !p1 || !ai) return;
    matchTelemetry.ticks++;
    if (!p1.grounded || p1.y < (ai.y - 55)) matchTelemetry.playerAirTicks++;
    if (p1.state === 'DASH' && matchTelemetry.lastP1State !== 'DASH') matchTelemetry.playerDashCount++;
    if (p1.state === 'ATTACK') {
      matchTelemetry.playerAtkTicks++;
      if (p1.activeSkillMeta && matchTelemetry.lastP1State !== 'ATTACK') matchTelemetry.playerSkillCount++;
    }
    matchTelemetry.lastP1State = p1.state;
  }

  function recordMatchResult(playerWon, trialLv) {
    if (!brain.enabled) return;
    const t = matchTelemetry || { ticks: 300, playerAirTicks: 60, playerDashCount: 4, playerSkillCount: 4, playerAtkTicks: 80 };
    const secs = Math.max(3, t.ticks / 60);

    // Measure player habits this match
    const obsAir = clamp(t.playerAirTicks / Math.max(1, t.ticks), 0, 1);
    const obsDash = clamp((t.playerDashCount / secs) * 1.4, 0, 1);
    const obsSkill = clamp((t.playerSkillCount / secs) * 2.0, 0, 1);
    const obsAggro = clamp((t.playerAtkTicks / Math.max(1, t.ticks)) * 2.2, 0, 1);

    // Exponential moving average of player habits
    const lr = 0.24;
    const h = brain.playerHabits;
    h.airRate = h.airRate * (1 - lr) + obsAir * lr;
    h.dashRate = h.dashRate * (1 - lr) + obsDash * lr;
    h.skillRate = h.skillRate * (1 - lr) + obsSkill * lr;
    h.aggressionRate = h.aggressionRate * (1 - lr) + obsAggro * lr;

    // Reinforcement update: bots adapt faster when they lose to the player
    const adaptRate = playerWon ? 0.085 : 0.03;
    const levelFactor = clamp((trialLv || 1) / 100, 0.08, 1.0);
    const w = brain.weights;

    w.antiAir     = clamp(w.antiAir     + (h.airRate - 0.18) * adaptRate + levelFactor * 0.015, 0.25, 0.92);
    w.dashPunish  = clamp(w.dashPunish  + (h.dashRate - 0.20) * adaptRate + levelFactor * 0.012, 0.20, 0.88);
    w.parrySense  = clamp(w.parrySense  + (h.skillRate - 0.18) * adaptRate + levelFactor * 0.012, 0.12, 0.78);
    w.aggression  = clamp(w.aggression  + (playerWon ? 0.025 : -0.01) + (0.45 - h.aggressionRate) * 0.03, 0.28, 0.86);
    w.skillTiming = clamp(w.skillTiming + (playerWon ? 0.03 : 0.01) + levelFactor * 0.01, 0.25, 0.90);
    w.comboExtend = clamp(w.comboExtend + (playerWon ? 0.035 : 0.012), 0.35, 0.92);

    brain.matchesAnalyzed++;
    if (playerWon) brain.playerWins++; else brain.botWins++;
    brain.generation = 1 + Math.floor(brain.matchesAnalyzed / 2) + Math.floor((trialLv || 1) / 12);

    matchTelemetry = null;
    saveBrain();
  }

  // Returns tuned tactical parameters for a Trials bot based on learned brain + Trial Level
  function getTacticalProfile(trialLv) {
    const lv = Math.max(1, trialLv || 1);
    const lvScale = clamp(lv / 80, 0.1, 1.0);
    const w = brain.weights;
    return {
      enabled: brain.enabled,
      generation: brain.generation,
      antiAirProb: clamp(w.antiAir * (0.65 + lvScale * 0.45), 0.28, 0.94),
      dashPunishProb: clamp(w.dashPunish * (0.60 + lvScale * 0.48), 0.20, 0.88),
      parryProb: clamp(w.parrySense * (0.45 + lvScale * 0.55), 0.08, 0.55),
      skillProb: clamp(w.skillTiming * (0.60 + lvScale * 0.45), 0.22, 0.85),
      comboProb: clamp(w.comboExtend * (0.65 + lvScale * 0.42), 0.35, 0.92),
      reactMs: Math.max(95, Math.round(250 - lvScale * 115 - Math.min(40, brain.generation * 2)))
    };
  }

  SE.BotLearningAI = {
    getBrain: () => brain,
    isEnabled: () => Boolean(brain.enabled),
    setEnabled(val) { brain.enabled = Boolean(val); saveBrain(); },
    resetBrain() { brain = JSON.parse(JSON.stringify(DEFAULT_BRAIN)); saveBrain(); return brain; },
    startMatch: startMatchTelemetry,
    observeFrame,
    recordMatchResult,
    getTacticalProfile,
    getSummaryText() {
      const w = brain.weights;
      return `AI-UP GEN ${brain.generation} (${brain.matchesAnalyzed} matches) • Anti-Air ${Math.round(w.antiAir * 100)}% • Parry ${Math.round(w.parrySense * 100)}% • Dash-Counter ${Math.round(w.dashPunish * 100)}%`;
    }
  };
})();
