// ---- Live Traffic + Weather Fetch ----
async function fetchLive() {
  try {
    const r = await request(`/radar/api/live?lat=${HOME_LAT}&lon=${HOME_LON}`);
    const d = await r.json();
    if (!r.ok || !Array.isArray(d.ac)) return;
    state.failed = false;
    state.lastFetchTs = performance.now();
    state.wx = d.wx || state.wx;
    const nextIds = new Set();
    const list = (RECEIVER ? receiverPlanes(d.ac) : d.ac)
      .filter(
        (a) =>
          a &&
          typeof a.id === 'string' &&
          Number.isFinite(a.dx) &&
          Number.isFinite(a.dy) &&
          Number.isFinite(a.alt) &&
          Number.isFinite(a.lat) &&
          Number.isFinite(a.lon),
      )
      .map(englishFlight)
      .map((a) => {
        nextIds.add(a.id);
        let tr = state.trails[a.id];
        if (!tr) {
          tr = [];
          if (!RECEIVER && a.hdg != null && a.spd > 80) {
            const rad = ((a.hdg + 180) * Math.PI) / 180;
            const lenKm = a.spd > 500 ? 9.0 : 5.0;
            for (let i = 5; i >= 1; i--) {
              const dk = lenKm * (i / 5);
              tr.push([...destination(Math.sin(rad) * dk, -Math.cos(rad) * dk, a.lon, a.lat), a.alt]);
            }
          }
        } else {
          const last = tr[tr.length - 1];
          if (!last || Math.hypot(a.lon - last[0], a.lat - last[1]) > 0.0025) {
            tr.push([a.lon, a.lat, a.alt]);
            if (tr.length > 22) tr.shift();
          }
        }
        state.trails[a.id] = tr;
        return a;
      });
    Object.keys(state.trails).forEach((k) => {
      if (!nextIds.has(k)) delete state.trails[k];
    });
    state.ac = list;
    if (RECEIVER) recordReceiver(list);
    clock();
    updateUI();
  } catch (e) {
    if (RECEIVER) {
      if (state.detailAc) closeDetail();
      state.lastFetchTs = 0;
      state.ac = [];
      put('feed', 'OFFLINE');
      $('feed').classList.remove('connected');
      state.failed = true;
      updateUI();
    }
  }
}

function getLiveAc() {
  if (state.lastFetchTs && performance.now() - state.lastFetchTs > 90000) return [];
  const dtS = state.lastFetchTs ? Math.min(45, (performance.now() - state.lastFetchTs) / 1000) : 0;
  return state.ac.map((a) => {
    let dx = a.dx,
      dy = a.dy;
    if (!RECEIVER && a.hdg != null && a.spd > 100 && dtS > 0.4) {
      const rad = (a.hdg * Math.PI) / 180,
        step = (a.spd / 3600) * dtS;
      dx += Math.sin(rad) * step;
      dy -= Math.cos(rad) * step;
    }
    const dist = Math.hypot(dx, dy);
    const brg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    const relAltKm = a.ground ? 0 : Math.max(0, (a.alt - HOME_ALT_M) / 1000.0);
    const elev = Math.max(
      0,
      Math.min(90, Math.round((Math.atan2(relAltKm, Math.max(0.05, dist)) * 180) / Math.PI)),
    );
    let cpa = 999,
      etaMin = null,
      closing = false,
      closingSpd = 0;
    if (a.hdg != null && a.spd > 120 && dist > 0.5) {
      const vx = Math.sin((a.hdg * Math.PI) / 180),
        vy = -Math.cos((a.hdg * Math.PI) / 180);
      const along = -(dx * vx + dy * vy);
      // Closing velocity toward home (km/h)
      closingSpd = (along / Math.max(0.5, dist)) * a.spd;
      if (along > 1.0) {
        cpa = Math.hypot(dx + along * vx, dy + along * vy);
        closing = closingSpd >= 200 && cpa <= 18.0;
        if (dist > OVERHEAD_KM) {
          const mins = (along / a.spd) * 60.0;
          if (cpa <= 6.5 && mins >= 0.3 && mins <= 6.0) etaMin = mins;
        }
      }
    }
    return {
      ...a,
      dx,
      dy,
      dist,
      brg,
      elev,
      cpa,
      etaMin,
      closing,
      closingSpd,
      ...(RECEIVER && !a.org && !a.dst
        ? {
            org: pointNames[Math.round(brg / 45) % 8],
            org_cn: 'BEARING',
            dst: a.hdg == null ? '---' : pointNames[Math.round(a.hdg / 45) % 8],
            dst_cn: 'TRACK',
            rt: a.hdg == null ? 'NO TRACK' : 'TRK ' + a.hdg + '°',
          }
        : {}),
    };
  });
}

function detectPhase(a) {
  const nearYiw = station.code === 'YIW' && Math.hypot(a.lon - YIW_LON, a.lat - YIW_LAT) < 0.14;
  if (a.ground || (!RECEIVER && a.alt - HOME_ALT_M < 120)) {
    if (nearYiw && a.org === 'YIW') return a.spd >= 85 ? 'TAKEOFF' : a.spd >= 8 ? 'TAXI OUT' : 'PUSHBACK';
    if (nearYiw && a.dst === 'YIW') return a.spd >= 85 ? 'ROLLOUT' : a.spd >= 8 ? 'TAXI IN' : 'AT GATE';
    return a.spd >= 85 ? 'ROLL' : 'TAXI';
  }
  if (RECEIVER && a.vs == null) return 'AIRBORNE';
  if (a.alt - HOME_ALT_M < 2500) {
    if (a.vs > 220 || (nearYiw && a.org === 'YIW')) return 'DEPARTURE';
    if (a.vs < -220 || (nearYiw && a.dst === 'YIW')) return 'FINAL';
  }
  return a.vs > 350 ? 'CLIMB' : a.vs < -350 ? 'DESCENT' : 'CRUISE';
}

function pickActive(live) {
  const inRange = live.filter((a) => a.dist <= state.rangeKm);
  const winVis = live.filter(isInWindowFOV).sort((x, y) => x.dist - y.dist)[0] || null;
  const ov = live.find((a) => a.dist <= OVERHEAD_KM);
  const eta = live.filter((a) => a.etaMin !== null).sort((x, y) => x.etaMin - y.etaMin)[0] || null;
  if (winVis)
    return {
      active: winVis,
      isOverhead: winVis.dist <= OVERHEAD_KM,
      winVis,
      etaTarget: eta,
      inRange,
      edgeCount: live.length - inRange.length,
    };

  if (state.selectedId && performance.now() < state.manualLockUntil) {
    const hit = live.find((a) => a.id === state.selectedId);
    if (hit)
      return {
        active: hit,
        isOverhead: hit.dist <= OVERHEAD_KM,
        winVis: null,
        etaTarget: eta,
        inRange,
        edgeCount: live.length - inRange.length,
      };
  }
  if (ov)
    return {
      active: ov,
      isOverhead: true,
      winVis: null,
      etaTarget: eta,
      inRange,
      edgeCount: live.length - inRange.length,
    };
  if (eta)
    return {
      active: eta,
      isOverhead: false,
      winVis: null,
      etaTarget: eta,
      inRange,
      edgeCount: live.length - inRange.length,
    };
  if (inRange.length > 0) {
    const idx = Math.floor((DEMO ? performance.now() : Date.now()) / 45000) % inRange.length;
    return {
      active: inRange[idx],
      isOverhead: false,
      winVis: null,
      etaTarget: eta,
      inRange,
      edgeCount: live.length - inRange.length,
    };
  }
  return {
    active: live[0] || null,
    isOverhead: false,
    winVis: null,
    etaTarget: eta,
    inRange,
    edgeCount: live.length - inRange.length,
  };
}

function renderLogoHtml(icao, big) {
  const code = String(icao || 'JET')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  if (!CUSTOM) return '<span class="carrier">' + code + '</span>';
  return `<img src="/radar/api/logo/${code}.png" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'" /><span class="logo-fb" style="display:none;font-size:${big ? 13 : 9}px">${code}</span>`;
}

function updateUI() {
  const live = getLiveAc();
  recordSkycards(live);
  if (state.splitFlapOn) renderSplitFlap(live, false);
  const { active, isOverhead, winVis, etaTarget, inRange, edgeCount } = pickActive(live);

  // Persistent Continuous Alert: Drone RID > Window-Visible Flight > Approaching Aircraft
  const alertEl = document.getElementById('live-alert');
  const alertTxt = document.getElementById('live-alert-txt');
  const activeDrone = state.ridOn && state.drones.length > 0 ? state.drones[0] : null;
  const approaching =
    live
      .filter((a) => a.dist <= OVERHEAD_KM || a.etaMin !== null || (a.closing && a.dist <= 26.0))
      .sort((x, y) => x.dist - y.dist)[0] || null;
  const nowMs = Date.now();
  if ($('station-dialog').open) {
    fill(active, inRange, edgeCount, isOverhead);
    return;
  }
  if (state.stormMode && !activeDrone && !winVis) closeStormOverlay();
  if (activeDrone) {
    const ak = 'drone_' + activeDrone.id;
    state.activeAlertKey = ak;
    alertTxt.textContent = `RID  ·  ${clean(activeDrone.id)}  /  ${activeDrone.hasLoc ? Math.round(activeDrone.dist * 1000) + ' m' : activeDrone.rssi + ' dBm'}`;
    alertEl.className = 'live-alert show drone';
    if (state.idleOn) exitIdleSS();
    if (!state.dismissedStormKeys[ak] || nowMs > state.dismissedStormKeys[ak]) {
      renderStormCard('drone', activeDrone);
    }
    if (
      (!state.mutedAlertKeys[ak] || nowMs > state.mutedAlertKeys[ak]) &&
      nowMs - state.lastBeepTs >= 12000
    ) {
      state.lastBeepTs = nowMs;
      playAlertBeep('drone');
    }
  } else if (winVis) {
    const ak = 'win_' + winVis.id;
    state.activeAlertKey = ak;
    const hint = windowPosHint(winVis);
    alertTxt.textContent = `WINDOW · ${setLabelDir(winVis)} · ${winVis.cs} · ${winVis.elev}°`;
    alertEl.className = 'live-alert show win';
    if (state.idleOn) exitIdleSS();
    if (!state.dismissedStormKeys[ak] || nowMs > state.dismissedStormKeys[ak]) {
      renderStormCard('win', winVis);
    }
    if (
      (!state.mutedAlertKeys[ak] || nowMs > state.mutedAlertKeys[ak]) &&
      nowMs - state.lastBeepTs >= 12000
    ) {
      state.lastBeepTs = nowMs;
      playAlertBeep('win');
      const wk = winVis.id + '_win';
      if (!state.spokenIds[wk]) {
        state.spokenIds[wk] = nowMs;
        speakTower(
          !CUSTOM
            ? `In view. ${winVis.cs}. ${setLabelDir(winVis)}. Elevation ${winVis.elev} degrees.`
            : `抬头看窗外，${hint}，${winVis.cnAirline || ''} ${winVis.cs}，${(winVis.cnRoute || '').replace('→', '飞往')}，仰角 ${winVis.elev} 度，距离 ${winVis.dist.toFixed(1)} 公里。`,
        );
      }
    }
  } else if (approaching) {
    const ak = 'app_' + approaching.id;
    state.activeAlertKey = ak;
    alertTxt.textContent = `INBOUND · ${approaching.cs}  /  ${pointNames[Math.round(approaching.brg / 45) & 7]}   ${approaching.dist.toFixed(1)} km  ·  ${approaching.elev}°`;
    alertEl.className = 'live-alert show approach';
    if (state.idleOn && approaching.dist <= 15.0) exitIdleSS();
    if (
      (!state.mutedAlertKeys[ak] || nowMs > state.mutedAlertKeys[ak]) &&
      nowMs - state.lastBeepTs >= 10000
    ) {
      state.lastBeepTs = nowMs;
      playAlertBeep('approach');
    }
  } else {
    state.activeAlertKey = '';
    alertEl.className = 'live-alert';
    if (state.stormMode) closeStormOverlay();
  }

  document.getElementById('hero-card').classList.toggle('alert', isOverhead || !!winVis);
  document.getElementById('radar-shell').classList.toggle('alert', isOverhead || !!winVis);

  // Tower auto announcement
  const actualOver = live.find((x) => x.dist <= OVERHEAD_KM);
  const vt = actualOver || (etaTarget && etaTarget.etaMin <= 3.0 ? etaTarget : null);
  if (vt) {
    const vk = vt.id + (actualOver ? '_ov' : '_eta');
    if (!state.spokenIds[vk]) {
      state.spokenIds[vk] = Date.now();
      const dCn = DIRS_CN[Math.round(vt.brg / 45) & 7];
      const rtSpk = vt.cnRoute ? vt.cnRoute.replace('→', '飞往') : '';
      const msg = actualOver
        ? `注意，${vt.cnAirline || ''} ${vt.cs}，${rtSpk}，正从${dCn}方向头顶 ${vt.dist.toFixed(1)} 公里掠过，仰角 ${vt.elev} 度。`
        : `预告，${vt.cnAirline || ''} ${vt.cs}，${rtSpk}，预计 ${Math.max(1, Math.round(vt.etaMin))} 分钟后从${dCn}方向头顶掠过。`;
      speakTower(
        CUSTOM
          ? msg
          : `${vt.cs}. ${actualOver ? 'Passing overhead' : 'Approaching in ' + Math.round(vt.etaMin) + ' minutes'}.`,
      );
    }
  }

  fill(active, inRange, edgeCount, isOverhead);
  if (state.mutedAlertKeys[state.activeAlertKey] > Date.now()) alertEl.className = 'live-alert';
}

window.lockAc = (id) => {
  state.selectedId = id;
  state.manualLockUntil = performance.now() + 180000;
  updateUI();
};
function loop(now) {
  if (now - frameTime < 32) {
    requestAnimationFrame(loop);
    return;
  }
  frameTime = now;
  const t = now / 1000,
    live = getLiveAc(),
    { active, isOverhead } = pickActive(live);
  if (!state.idleOn && !state.splitFlapOn && !state.stormMode) chart(t, live, active);
  // 3D fallback render when photo is not shown
  if (active && state.force3D) {
    render3DFallback(active.typ, t, active.vs);
  }

  // Auto-enter Idle dimmed Screensaver after 180s idle
  if (
    autoDim &&
    !state.stormMode &&
    !document.querySelector('dialog[open],.modal-bg.show') &&
    !state.idleOn &&
    !state.detailAc &&
    !state.worldOpen &&
    !state.splitFlapOn &&
    now - state.lastActTs > IDLE_SS_MS
  ) {
    enterIdleSS();
  }
  if (state.idleOn) {
    drawIdleScreensaver(t, live, active, isOverhead);
  }

  // Live Mini PFD, World Reach Map & Full-Screen Storm Alert animations
  if (state.stormMode) drawStormOverlay(t);
  if (state.detailAc) drawMiniPFD(state.detailAc, t);
  if (state.worldOpen) drawWorldMap(t);

  vuCtx.clearRect(0, 0, 120, 16);
  for (let i = 0; i < 13; i++) {
    const h =
      state.speaking || state.livePlaying
        ? 3 + Math.abs(Math.sin(t * 6 + i * 0.51)) * 12 * volume()
        : [3, 4, 5, 7, 9, 10, 12, 15, 16, 13, 10, 7, 4][i] * Math.max(0.1, volume() + 0.27);
    vuCtx.fillStyle = volume() ? '#bae890' : '#5d9280';
    vuCtx.fillRect(i * 9.25, 16 - h, 7.5, h);
  }
  requestAnimationFrame(loop);
}
initStation();
smoothMapClicks();
paintJet();
clock();
tune();
setInterval(clock, 1000);
fetchLive();
fetchStations();

fetchHistory();
setInterval(fetchLive, RECEIVER ? 5000 : 20000);
setInterval(fetchStations, 30000);

setInterval(fetchHistory, 60000);
setInterval(() => updateUI(), 1000);
requestAnimationFrame(loop);
