// ---- Device Battery Indicator (Native Android Bridge + Web Battery API) ----
function updateBatteryUI(pct, chg) {
  if (pct == null || isNaN(pct)) return;
  state.batPct = Math.max(0, Math.min(100, Math.round(pct)));
  state.batChg = !!chg;
  const pill = document.getElementById('bat-pill');
  const fill = document.getElementById('bat-fill');
  const txt = document.getElementById('bat-txt');
  if (!pill) return;
  pill.classList.add('show');
  pill.classList.toggle('low', state.batPct <= 20 && !state.batChg);
  fill.style.width = `${state.batPct}%`;
  txt.textContent = `${state.batChg ? '⚡' : ''}${state.batPct}%`;
}
function initBatteryMonitor() {
  const pollNative = () => {
    try {
      if (!DEMO && window.PadBattery && typeof window.PadBattery.getStatus === 'function') {
        const raw = JSON.parse(window.PadBattery.getStatus());
        if (raw && raw.pct >= 0) {
          updateBatteryUI(raw.pct, raw.charging);
          return true;
        }
      }
    } catch (e) {}
    return false;
  };
  if (pollNative()) {
    setInterval(pollNative, 15000);
    return;
  }
  if (navigator.getBattery) {
    navigator
      .getBattery()
      .then((b) => {
        const sync = () => updateBatteryUI(b.level * 100, b.charging);
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {});
  }
}
initBatteryMonitor();

// ---- Drone Remote ID (RID) Scanner: Native Pad Pro BLE 0xFFFA + /radar/api/drones ----
function toggleRid() {
  state.ridOn = !state.ridOn;
  if (!state.ridOn) {
    state.drones = [];
    updateUI();
  } else pollDrones();
  document.getElementById('btn-rid').classList.toggle('on-g', state.ridOn);
  document.getElementById('rid-pill').classList.toggle('show', state.ridOn);
}
function fmtFullTs(ts) {
  if (!ts) return '--';
  const dt = new Date(ts * 1000);
  return dayStamp.format(dt) + ' ' + yiwu.format(dt);
}
function reportLocalDronesToServer(localDrones) {
  if (!CUSTOM || !settings.shareRemoteId || !localDrones?.length) return;
  const now = Date.now();
  const batch = localDrones.filter(
    (d) => !state.lastDroneReportTs[d.id] || now - state.lastDroneReportTs[d.id] > 10000,
  );
  if (!batch.length) return;
  batch.forEach((d) => {
    state.lastDroneReportTs[d.id] = now;
  });
  const payload = batch.map((d) => ({ ...d, source: state.ridBle5 ? 'PadPro-BLE5' : 'PadPro-BLE' }));
  request('/radar/api/rid', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ drones: payload }),
  })
    .then((r) => r.json())
    .then((res) => {
      if (res && typeof res.log_count === 'number') state.droneLogCount = res.log_count;
    })
    .catch(() => {});
}
async function openDroneLog() {
  if (RECEIVER) {
    showCapToast('REMOTE ID FEED REQUIRED');
    return;
  }
  document.getElementById('dlog-modal').classList.add('show');
  try {
    const r = await request('/radar/api/drones/log');
    const d = await r.json();
    state.droneLogCount = d.total || 0;
    document.getElementById('dlog-stats').innerHTML =
      `Detections <b>${d.total || 0}</b>  · Unique <b>${d.unique || 0}</b> aircraft · Closest <b>${d.closest_m != null ? d.closest_m + 'm' : '--'}</b>`;
    const items = d.items || [];
    document.getElementById('dlog-list').innerHTML = items.length
      ? items
          .map((it) => {
            const distTxt = it.min_dist != null ? `Closest ${it.min_dist}m` : 'Signal only';
            const pilotTxt = it.hasPilot ? 'Controller located' : 'No controller location';
            const durSec = Math.max(1, (it.last_ts || it.first_ts) - it.first_ts);
            return `<div class="dlog-row">
            <div><b style="color:inherit">${clean(it.id)}</b><div style="font-size:10px;color:var(--mut)">${clean(it.source)} · ${it.count || 1} packets</div></div>
            <div><b>${distTxt}</b> · ALT ${it.max_alt}m · Speed ${it.max_spd} km/h<div style="font-size:11px;color:inherit">${pilotTxt}</div></div>
            <div style="font-size:11px;color:var(--mut)">${it.hasLoc ? 'Position received' : 'No position'}<div style="color:inherit">Peak ${it.max_rssi} dBm</div></div>
            <div style="text-align:right;font-size:11px;color:var(--mut)">${fmtFullTs(it.first_ts)}<div>Duration ${durSec}s</div></div>
          </div>`;
          })
          .join('')
      : `<div style="color:var(--mut);padding:26px;font-size:13px">No Remote ID detections recorded.</div>`;
  } catch {
    put('dlog-stats', 'Unavailable');
    put('dlog-list', 'Cannot load the log. Try Refresh.');
  }
}
function closeDroneLog() {
  $('dlog-modal').classList.remove('show');
}
async function pollDrones() {
  if (RECEIVER) {
    put('rid-pill', 'RID · N/A');
    return;
  }
  const pill = document.getElementById('rid-pill');
  if (!state.ridOn) {
    pill.classList.remove('show');
    return;
  }
  let merged = [];

  try {
    if (CUSTOM && window.PadDroneRID && typeof window.PadDroneRID.getState === 'function') {
      const st = JSON.parse(window.PadDroneRID.getState(), safeField);

      state.ridStatus = st.status || (st.scanning ? 'BLE_ACTIVE' : 'IDLE');
      state.ridBle5 = !!st.ble5;
      state.ridPackets = st.packets || 0;
      if (Array.isArray(st.drones) && st.drones.length) {
        merged = merged.concat(st.drones);
        reportLocalDronesToServer(st.drones);
      }
    }
  } catch (e) {}
  try {
    const r = await request('/radar/api/rid');
    const d = await r.json();
    if (typeof d.log_count === 'number') state.droneLogCount = d.log_count;
    if (Array.isArray(d.drones)) {
      state.yokeRidOnline = !!d.yoke_online;
      state.yokeCaps = d.yoke_caps || {};
      const seen = new Set(merged.map((x) => x.id));
      d.drones.forEach((x) => {
        if (!seen.has(x.id)) merged.push(x);
      });
    }
  } catch (e) {}
  if (!state.ridOn) return;
  state.drones = merged.map((dr) => {
    let dx = 0,
      dy = 0,
      dist = 0,
      brg = 0;
    if (dr.hasLoc && dr.lat && dr.lon) {
      [dx, dy] = stationXY(dr.lon, dr.lat);
      dist = Math.hypot(dx, dy);
      brg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    }
    return { ...dr, dx, dy, dist, brg };
  });
  syncRid();
  if (state.drones.length > 0) {
    pill.classList.add('hot');
    const top = state.drones[0];

    syncRid();
    if (
      !(state.mutedAlertKeys['drone_' + top.id] > Date.now()) &&
      (!state.spokenDrones[top.id] || Date.now() - state.spokenDrones[top.id] > 180000)
    ) {
      state.spokenDrones[top.id] = Date.now();
      const dirCn = DIRS_CN[Math.round(top.brg / 45) & 7];
      const msg = top.hasLoc
        ? `低空告警，${dirCn}方向 ${Math.round(top.dist * 1000)} 米处侦测到无人机 ${top.id}，高度 ${Math.max(0, Math.round(top.hgt || top.alt))} 米。`
        : `低空告警，附近蓝牙侦测到无人机广播信号 ${top.id}。`;
      showCapToast(` Drone detected · ${top.id}`);
      speakTower(msg);
    }
  } else {
    pill.classList.remove('hot');

    syncRid();
  }
}
setInterval(pollDrones, 2500);
setTimeout(pollDrones, 800);
