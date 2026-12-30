// ---- WebAudio Helper (Flap Clack + SSR Capture Chime) ----
let audioCtx = null;
function ensureAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// Mechanical Split-Flap Clack Sound
function playFlapSound(bursts) {
  if (!volume()) return;
  try {
    const ac = ensureAudioCtx();
    const n = Math.min(6, bursts || 2);
    for (let i = 0; i < n; i++) {
      const t0 = ac.currentTime + i * 0.048;
      const osc = ac.createOscillator(),
        g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 + Math.random() * 90, t0);
      osc.frequency.exponentialRampToValueAtTime(75, t0 + 0.025);
      g.gain.setValueAtTime(0.06 * volume(), t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.028);
      osc.connect(g).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.03);
    }
  } catch (e) {}
}

// Auto-resume live radio after MiniMax TTS or alert beeps (handles Android AudioFocus duck/pause)
function restoreLiveRadio() {
  if (!state.liveChannel) return;
  vhhhAudio.volume = volume() * (state.speaking ? 0.2 : 1);
  if (!state.speaking && vhhhAudio.paused) {
    if (!vhhhAudio.src) {
      const ch = CHANNELS[state.liveChannel];
      if (ch) vhhhAudio.src = `${ch.url}?t=${Date.now()}`;
    }
    vhhhAudio.play().catch(() => {});
  }
}

// Continuous Alert Beeps (Window-Visible Flight + Approaching Radar Ping + Active Drone RID)
function playAlertBeep(kind) {
  if (!volume()) return;
  try {
    if (state.liveChannel && !state.speaking) vhhhAudio.volume = volume() * 0.28;
    const ac = ensureAudioCtx();
    if (kind === 'approach') {
      // Classic ATC sonar radar ping-ping
      [1180, 1480].forEach((f, idx) => {
        const t0 = ac.currentTime + idx * 0.14;
        const osc = ac.createOscillator(),
          g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.055 * volume(), t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
        osc.connect(g).connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.28);
      });
      setTimeout(restoreLiveRadio, 520);
      return;
    }
    const freqs = kind === 'drone' ? [1320, 990, 1320] : [784, 1046.5];
    freqs.forEach((f, idx) => {
      const t0 = ac.currentTime + idx * 0.11;
      const osc = ac.createOscillator(),
        g = ac.createGain();
      osc.type = kind === 'drone' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime((kind === 'drone' ? 0.045 : 0.06) * volume(), t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
    setTimeout(restoreLiveRadio, 650);
  } catch (e) {}
}
window.ackCurrentAlert = function () {
  if (state.activeAlertKey) {
    state.mutedAlertKeys[state.activeAlertKey] = Date.now() + 300000;
    state.dismissedStormKeys[state.activeAlertKey] = Date.now() + 300000;
  }
  closeStormOverlay();
  restoreLiveRadio();
};
function closeStormOverlay() {
  state.stormMode = null;
  state.stormSig = '';
  document.getElementById('storm-ov').classList.remove('show');
}
function renderStormCard(kind, target) {
  const ov = document.getElementById('storm-ov');
  const card = document.getElementById('storm-card');
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const sig =
    kind === 'drone'
      ? `d|${target.id}|${Math.round((target.dist || 0) * 1000)}|${target.hgt || target.alt}|${target.rssi}|${state.drones.length}`
      : `w|${target.id}|${Math.round(target.dist * 10)}|${target.elev}|${target.alt}`;
  state.stormMode = { kind, target };
  ov.classList.add('show');
  if (state.stormSig === sig) return;
  state.stormSig = sig;
  card.className = `storm-card ${kind}`;
  if (kind === 'drone') {
    const dTxt = target.hasLoc
      ? `${pointNames[Math.round(target.brg / 45) & 7]} ${Math.round(target.dist * 1000)} m · Height ${Math.max(0, target.hgt || target.alt)} m`
      : `Signal ${target.rssi ?? '—'} dBm`;
    const srcs = Array.from(
      new Set(state.drones.map((x) => x.source || (state.ridBle5 ? 'PadPro-BLE5' : 'PadPro-BLE'))),
    ).join(' + ');
    const pilotLine = target.hasPilot ? 'Controller located' : 'No controller position';
    card.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="storm-tag"> DRONE RID · DRONE DETECTED</span>
              <span style="font-family:monospace;font-size:12px;color:inherit">${clean(srcs)}</span>
            </div>
            <div class="storm-headline">${dTxt}</div>
            <div class="storm-route" style="font-size:26px">ID · ${clean(target.id)}</div>
            <div style="font-size:13px;color:inherit">Active · ${state.drones.length} · Log entries · ${state.droneLogCount} </div>
            <div class="storm-pills">
              <div class="storm-pill"><div class="storm-pill-k">DIST</div><div class="storm-pill-v">${target.hasLoc ? Math.round(target.dist * 1000) + 'm' : '--'}</div></div>
              <div class="storm-pill"><div class="storm-pill-k">HEIGHT</div><div class="storm-pill-v">${Math.max(0, target.hgt || target.alt)}m</div></div>
              <div class="storm-pill"><div class="storm-pill-k">SIGNAL</div><div class="storm-pill-v">${target.rssi ?? '—'} dBm</div></div>
            </div>
            <div style="font-family:monospace;font-size:12px;color:inherit;margin-top:4px">${pilotLine}</div>
          </div>
          <button class="storm-dismiss" onclick="ackCurrentAlert()">ACKNOWLEDGE · MUTE 5 MIN</button>
        `;
  } else {
    const hint = setLabelDir(target);
    const key = `${target.reg}|${target.hex}|${target.icao}|${target.typ}`;
    const phMeta = state.photoCache[key];
    const imgHtml = safePhoto(phMeta?.url)
      ? `<img src="${phMeta.url}" />`
      : `<span style="font-size:44px;opacity:0.32">✈</span>`;
    const routeBig = target.org && target.dst ? `${target.org} ✈ ${target.dst}` : target.rt || target.cs;
    card.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="storm-tag">WINDOW SIGHT · AIRCRAFT IN VIEW</span>
              <span style="font-family:monospace;font-size:12px;color:inherit">${target.cs} · ${target.reg || '--'}</span>
            </div>
            <div class="storm-headline">↗ ${hint}</div>
            <div class="storm-route">${routeBig}</div>
            <div style="font-size:13.5px;color:inherit">${target.flag || ''} ${target.al || target.icao} · ${target.rt || ''} · ${target.typ_full || target.typ}</div>
            <div class="storm-photo">${imgHtml}</div>
            <div class="storm-pills">
              <div class="storm-pill"><div class="storm-pill-k">ELEVATION</div><div class="storm-pill-v">${target.elev}°</div></div>
              <div class="storm-pill"><div class="storm-pill-k">DISTANCE</div><div class="storm-pill-v">${target.dist.toFixed(1)} km</div></div>
              <div class="storm-pill"><div class="storm-pill-k">ALTITUDE</div><div class="storm-pill-v">${target.alt}m</div></div>
            </div>
          </div>
          <button class="storm-dismiss" onclick="ackCurrentAlert()">SEEN · MUTE 5 MIN</button>
        `;
  }
}
function drawStormOverlay(t) {
  if (!state.stormMode) return;
  const sc = document.getElementById('storm-c');
  if (!sc) return;
  const rect = sc.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(400, Math.round(rect.width)),
    H = Math.max(260, Math.round(rect.height));
  if (sc.width !== Math.round(W * dpr) || sc.height !== Math.round(H * dpr)) {
    sc.width = Math.round(W * dpr);
    sc.height = Math.round(H * dpr);
  }
  const c = sc.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const isDrone = state.stormMode.kind === 'drone';
  const baseRGB = isDrone ? '245,79,30' : '169,228,204';
  const cx = W * 0.25,
    cy = H * 0.5,
    R = Math.min(W * 0.22, H * 0.4);
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);

  const bg = c.createRadialGradient(cx, cy, 12, cx, cy, Math.max(W, H) * 0.72);
  bg.addColorStop(0, isDrone ? '#003a3a' : '#064943');
  bg.addColorStop(1, '#002322');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  // Full-screen breathing警戒 vignette & aviation corner crop-marks
  const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.68);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, `rgba(${baseRGB},${(0.22 + 0.18 * pulse).toFixed(2)})`);
  c.fillStyle = vg;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = `rgba(${baseRGB},${(0.55 + 0.45 * pulse).toFixed(2)})`;
  c.lineWidth = 4;
  c.strokeRect(6, 6, W - 12, H - 12);
  const m = 18,
    l = 34;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(m, m + l);
  c.lineTo(m, m);
  c.lineTo(m + l, m);
  c.moveTo(W - m - l, m);
  c.lineTo(W - m, m);
  c.lineTo(W - m, m + l);
  c.moveTo(m, H - m - l);
  c.lineTo(m, H - m);
  c.lineTo(m + l, H - m);
  c.moveTo(W - m - l, H - m);
  c.lineTo(W - m, H - m);
  c.lineTo(W - m, H - m - l);
  c.stroke();

  // Storm Radar on Left (Codex Air Canvas Dual Counter-Sweeps + 4-Segment Rotating Shockwaves)
  c.strokeStyle = `rgba(${baseRGB},0.24)`;
  c.lineWidth = 1.1;
  for (const f of [0.33, 0.66, 1.0]) {
    c.beginPath();
    c.arc(cx, cy, R * f, 0, Math.PI * 2);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(cx - R, cy);
  c.lineTo(cx + R, cy);
  c.moveTo(cx, cy - R);
  c.lineTo(cx, cy + R);
  c.stroke();

  const a1 = (t * 2.0) % (Math.PI * 2);
  const a2 = Math.PI * 2 - ((t * 1.4) % (Math.PI * 2));
  const cg = c.createConicGradient(a1 - Math.PI / 2, cx, cy);
  cg.addColorStop(0, `rgba(${baseRGB},0)`);
  cg.addColorStop(0.82, `rgba(${baseRGB},0)`);
  cg.addColorStop(1, `rgba(${baseRGB},0.34)`);
  c.fillStyle = cg;
  c.beginPath();
  c.arc(cx, cy, R, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = `rgba(${baseRGB},0.95)`;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(cx, cy);
  c.lineTo(cx + Math.sin(a1) * R, cy - Math.cos(a1) * R);
  c.stroke();
  c.strokeStyle = `rgba(${baseRGB},0.55)`;
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(cx, cy);
  c.lineTo(cx + Math.sin(a2) * R, cy - Math.cos(a2) * R);
  c.stroke();
  c.strokeStyle = isDrone ? '#ffd8c3' : '#ffe599';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(cx, cy, R + 4, a1 - Math.PI / 2 - 0.2, a1 - Math.PI / 2 + 0.02);
  c.stroke();

  // 3 Layers of 4-Segment Rotating Broken Shockwaves (Codex radarArc style)
  for (let w = 0; w < 3; w++) {
    const p = (t * 0.6 + w * 0.33) % 1;
    const sr = R * (0.12 + p * 0.96);
    c.strokeStyle = `rgba(${baseRGB},${((1 - p) * 0.85).toFixed(2)})`;
    c.lineWidth = 2;
    for (let j = 0; j < 4; j++) {
      const st = t * 0.85 + (j * Math.PI) / 2;
      c.beginPath();
      c.arc(cx, cy, sr, st, st + 0.82);
      c.stroke();
    }
  }
  // Trailing sparks
  state.stormSparks.forEach(([a, b, s]) => {
    const sa = a1 - a * 0.55,
      rr0 = R * (0.12 + b * 0.86);
    c.fillStyle = `rgba(${baseRGB},${((1 - a) * 0.65 * s).toFixed(2)})`;
    c.beginPath();
    c.arc(cx + Math.sin(sa) * rr0, cy - Math.cos(sa) * rr0, 1.5, 0, Math.PI * 2);
    c.fill();
  });
  // Target lock dot on storm radar
  const tg = state.stormMode.target;
  if (tg && tg.brg != null) {
    const ta = (tg.brg * Math.PI) / 180;
    const tr = R * (isDrone ? 0.52 : Math.min(0.88, Math.max(0.22, (tg.dist || 6) / getWinMaxKm())));
    const tx = cx + Math.sin(ta) * tr,
      ty = cy - Math.cos(ta) * tr;
    c.fillStyle = '#ffffff';
    c.shadowColor = `rgb(${baseRGB})`;
    c.shadowBlur = 14;
    c.beginPath();
    c.arc(tx, ty, 6, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    c.font = 'bold 13px ui-monospace, Menlo, monospace';
    c.fillStyle = '#ffffff';
    c.fillText(isDrone ? ` ${tg.id}` : `✈ ${tg.cs}`, tx + 11, ty + 4);
  }
}
function isInWindowFOV(a) {
  if (!a || a.dist > getWinMaxKm() || a.ground || a.alt - HOME_ALT_M < 180) return false;
  const az = a.brg;
  const azOk = windowFraction(az) <= 1;
  return azOk && a.elev >= WIN_EL_MIN && a.elev <= WIN_EL_MAX;
}
function windowPosHint(a) {
  const hFrac = windowFraction(a.brg);
  const vFrac = (a.elev - WIN_EL_MIN) / (WIN_EL_MAX - WIN_EL_MIN);
  const hTxt = hFrac < 0.33 ? '窗框左侧' : hFrac > 0.67 ? '窗框右侧' : '窗框正中';
  const vTxt = vFrac < 0.33 ? '树冠上方' : vFrac > 0.67 ? '靠窗顶' : '中上部';
  return `${hTxt}·${vTxt}`;
}

// Gentle SSR Capture Chime
function playCaptureChime() {
  if (!volume()) return;
  try {
    const ac = ensureAudioCtx();
    [880, 1174.6, 1568].forEach((freq, idx) => {
      const t0 = ac.currentTime + idx * 0.09;
      const osc = ac.createOscillator(),
        g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.05 * volume(), t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      osc.connect(g).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  } catch (e) {}
}
