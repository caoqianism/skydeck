// ---- Tower Voice + 4-Station Live Radio Tuner (Auto-Ducking Dual Channel) ----
const CHANNELS = {
  vhhh: { url: '/radar/api/atc/vhhh', lbl: '● LIVE ATC · VHHH HONG KONG TOWER', desc: 'Hong Kong Tower' },
  krcu: {
    url: '/radar/api/radio/krcu',
    lbl: '● LIVE FM · KRCU 90.9',
    desc: 'KRCU 90.9 FM Public Radio (NPR / SEMO)',
  },
  kezs: { url: '/radar/api/radio/kezs', lbl: '● LIVE FM · KEZS K103', desc: 'K103 102.9 FM Country' },
  kzim: { url: '/radar/api/radio/kzim', lbl: '● LIVE AM · KZIM 960', desc: 'KZIM 960 AM News and Talk' },
};

// ---- Feature 1 (24h Historical Trails), Feature 2 (Night Amber), Feature 3 (Fullscreen+WakeLock), Feature 4 (Daily Report) ----
async function fetchHistory() {
  try {
    const r = await request('/radar/api/history');
    const d = await r.json();
    state.histTrails = d.trails || [];
    state.histSummary = d.summary || null;
    for (const x of Object.values(d.summary || {}))
      if (x?.cs) {
        x.al = en(x.al);
        x.rt = en(x.rt);
      }
    state.histDay = d.day || '';
  } catch (e) {}
}
function toggleHistTrails() {
  state.histOn = !state.histOn;
  document.getElementById('btn-hist').classList.toggle('on-g', state.histOn);
  if (state.histOn) fetchHistory();
}
function toggleNight() {
  state.nightAmber = !state.nightAmber;
  document.body.classList.toggle('night-amber', state.nightAmber);
  document.getElementById('btn-night').classList.toggle('on-a', state.nightAmber);
}
async function toggleFullscreen() {
  const btn = document.getElementById('btn-fs');
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      btn.classList.add('on-g');
      if ('wakeLock' in navigator) {
        try {
          state.wakeLock = await navigator.wakeLock.request('screen');
        } catch (e) {}
      }
    } else {
      await document.exitFullscreen();
      btn.classList.remove('on-g');
      if (state.wakeLock) {
        try {
          state.wakeLock.release();
        } catch (e) {}
        state.wakeLock = null;
      }
    }
  } catch (e) {}
}
async function openReport() {
  $('rep-modal').classList.add('show');
  put('rep-day', 'Loading report…');
  await fetchHistory();
  const s = state.histSummary || {};
  document.getElementById('rep-day').innerHTML = state.histSummary
    ? RECEIVER
      ? 'This session · 90 km sector'
      : 'Rolling 24 hours · ' + station.code + ' 90 km sector'
    : 'No history available';
  const cl = s.closest,
    fa = s.farthest,
    hi = s.highest,
    fs = s.fastest;
  document.getElementById('rep-cards').innerHTML = `
        <div class="stat-card"><div class="stat-k">FLIGHTS</div><div class="stat-v">${s.total_seen || 0}</div><div class="stat-s">90 km sector</div></div>
        <div class="stat-card"><div class="stat-k">OVERHEAD</div><div class="stat-v" style="color:var(--phos)">${s.overhead_cnt || 0}</div><div class="stat-s">Within 5 km</div></div>
        <div class="stat-card"><div class="stat-k">CLOSEST</div><div class="stat-v">${cl ? cl.dist.toFixed(1) + 'km' : '--'}</div><div class="stat-s">${cl ? cl.cs + ' · ' + (cl.rt || cl.al) : 'Pending'}</div></div>
        <div class="stat-card"><div class="stat-k">LONGEST ROUTE</div><div class="stat-v">${fa ? fa.route_km.toLocaleString() + 'km' : '--'}</div><div class="stat-s">${fa ? fa.cs + ' · ' + fa.rt : 'Pending'}</div></div>
        <div class="stat-card"><div class="stat-k">HIGHEST ALTITUDE</div><div class="stat-v" style="color:var(--phos)">${hi ? hi.alt.toLocaleString() + 'm' : '--'}</div><div class="stat-s">${hi ? hi.cs + ' · ' + (hi.rt || hi.al) : '--'}</div></div>
        <div class="stat-card"><div class="stat-k">TOP SPEED</div><div class="stat-v">${fs ? fs.spd + ' km/h' : '--'}</div><div class="stat-s">${fs ? fs.cs + ' · ' + (fs.rt || fs.al) : '--'}</div></div>
      `;
  const top = s.top_airlines || [];
  document.getElementById('rep-airlines').innerHTML = top.length
    ? top
        .map(
          ([name, cnt]) =>
            `<span class="mkey on-g" style="cursor:default">${en(name) || 'Other'} · ${cnt}</span>`,
        )
        .join('')
    : `<span style="color:var(--mut);font-size:12px">No airline data</span>`;
}
function closeReport() {
  document.getElementById('rep-modal').classList.remove('show');
}

// ---- World Reach Map (Real Natural Earth 110m Coastlines + Spherical Great-Circle Arcs) ----
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement;
  $('btn-fs').classList.toggle('on-g', full);
  if (!full && state.wakeLock) {
    state.wakeLock.release().catch(() => {});
    state.wakeLock = null;
  }
});
function gcPoints(lat1, lon1, lat2, lon2, steps) {
  const r1 = (lat1 * Math.PI) / 180,
    l1 = (lon1 * Math.PI) / 180;
  const r2 = (lat2 * Math.PI) / 180,
    l2 = (lon2 * Math.PI) / 180;
  const x1 = Math.cos(r1) * Math.cos(l1),
    y1 = Math.cos(r1) * Math.sin(l1),
    z1 = Math.sin(r1);
  const x2 = Math.cos(r2) * Math.cos(l2),
    y2 = Math.cos(r2) * Math.sin(l2),
    z2 = Math.sin(r2);
  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const om = Math.acos(dot);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    let x, y, z;
    if (om < 0.001) {
      x = x1;
      y = y1;
      z = z1;
    } else {
      const a = Math.sin((1 - f) * om) / Math.sin(om),
        b = Math.sin(f * om) / Math.sin(om);
      x = a * x1 + b * x2;
      y = a * y1 + b * y2;
      z = a * z1 + b * z2;
    }
    pts.push([(Math.atan2(y, x) * 180) / Math.PI, (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI]);
  }
  return pts;
}
async function openWorld() {
  state.worldOpen = true;
  document.getElementById('world-modal').classList.add('show');
  if (!state.worldRings.length) {
    try {
      const r0 = await request('/radar/world_land.json');
      state.worldRings = (await r0.json()).rings || [];
    } catch (e) {}
  }
  try {
    const r = await request('/radar/api/world');
    state.worldData = await r.json();
    for (const r of state.worldData.routes || []) {
      r.org_cn = cities[r.org] || r.org;
      r.dst_cn = cities[r.dst] || r.dst;
    }
  } catch (e) {
    state.worldData = { routes: [], cities_count: 0, routes_count: 0 };
  }
  const d = state.worldData;
  const maxKm = d.routes && d.routes.length ? Math.max(...d.routes.map((x) => x.km || 0)) : 0;
  document.getElementById('world-stats').innerHTML =
    `<b>${d.cities_count || 0}</b> cities · <b>${d.routes_count || 0}</b> routes · longest <b>${maxKm.toLocaleString()} km</b>`;
  document.getElementById('world-pills').innerHTML =
    (d.routes || [])
      .map(
        (rt) =>
          `<span class="mkey" style="cursor:default;padding:4px 9px;font-size:11px">${rt.org_cn}→${rt.dst_cn} <span style="color:var(--amber)">${rt.km} km</span></span>`,
      )
      .join('') ||
    `<span style="color:var(--mut);font-size:12px">${RECEIVER ? 'Route endpoints require an enriched flight source.' : 'New routes will appear as flights pass overhead.'}</span>`;
  drawWorldMap(performance.now() / 1000);
}
function closeWorld() {
  state.worldOpen = false;
  document.getElementById('world-modal').classList.remove('show');
}
function drawWorldMap(t) {
  if (!state.worldOpen) return;
  const wc = document.getElementById('world-c');
  if (!wc) return;
  const rect = wc.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(1, Math.round(rect.width)),
    H = Math.max(1, Math.round(rect.height));
  if (wc.width !== Math.round(W * dpr) || wc.height !== Math.round(H * dpr)) {
    wc.width = Math.round(W * dpr);
    wc.height = Math.round(H * dpr);
  }
  const c = wc.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#a6ddcc';
  c.fillRect(0, 0, W, H);
  // World in equirectangular projection
  const proj = (lon, lat) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
  // Graticule
  c.strokeStyle = '#386f6638';
  c.lineWidth = 0.8;
  for (let lo = -150; lo <= 180; lo += 30) {
    const [x] = proj(lo, 0);
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, H);
    c.stroke();
  }
  for (let la = -40; la <= 60; la += 20) {
    const [, y] = proj(0, la);
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
  }
  // Land outlines
  c.fillStyle = '#e9ebc9';
  c.strokeStyle = '#497970';
  c.lineWidth = 0.85;
  for (const ring of state.worldRings) {
    c.beginPath();
    ring.forEach(([lo, la], i) => {
      const [x, y] = proj(lo, la);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.closePath();
    c.fill();
    c.stroke();
  }
  // Spherical Great-Circle Arcs
  const routes = (state.worldData && state.worldData.routes) || [];
  const drawnCities = {};
  routes.forEach((rt, idx) => {
    const pts = gcPoints(rt.olat, rt.olon, rt.dlat, rt.dlon, 24);
    c.strokeStyle = idx < 5 ? '#d64517' : '#126e70';
    c.lineWidth = idx < 5 ? 1.65 : 1.05;
    c.beginPath();
    let prevX = null;
    pts.forEach(([lo, la], i) => {
      const [x, y] = proj(lo, la);
      if (i === 0 || (prevX !== null && Math.abs(x - prevX) > W * 0.45)) c.moveTo(x, y);
      else c.lineTo(x, y);
      prevX = x;
    });
    c.stroke();
    // Moving bead along geodesic
    const bi = Math.floor(((t * 0.24 + idx * 0.17) % 1) * (pts.length - 1));
    const [bx, by] = proj(pts[bi][0], pts[bi][1]);
    c.fillStyle = '#fff2d6';
    c.beginPath();
    c.arc(bx, by, 2.3, 0, Math.PI * 2);
    c.fill();
    drawnCities[rt.org] = [...proj(rt.olon, rt.olat), rt.org_cn];
    drawnCities[rt.dst] = [...proj(rt.dlon, rt.dlat), rt.dst_cn];
  });
  // City dots
  const labels = [];
  c.font = '750 12px Jet';
  Object.entries(drawnCities).forEach(([code, [x, y, name]]) => {
    c.fillStyle = '#003b3c';
    c.beginPath();
    c.arc(x, y, 2.5, 0, Math.PI * 2);
    c.fill();
    if (
      code !== station.code &&
      !labels.some(([xx, yy]) => Math.abs(xx - x) < 42 && Math.abs(yy - y) < 15) &&
      Math.hypot(x - proj(HOME_LON, HOME_LAT)[0], y - proj(HOME_LON, HOME_LAT)[1]) > 21
    ) {
      labels.push([x, y]);
      c.fillStyle = '#073c3d';
      c.fillText(code, x + 4, y - 4);
    }
  });
  // Yiwu Home Beacon
  const [yx, yy] = proj(HOME_LON, HOME_LAT);
  c.fillStyle = '#ed511e';
  c.shadowColor = '#ed511e';
  c.shadowBlur = 10;
  c.beginPath();
  c.arc(yx, yy, 4.2, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  c.font = '850 13px Jet';
  c.fillStyle = '#073c3d';
  c.fillText(station.code, yx > W - 45 ? yx - 38 : yx + 6, Math.max(12, Math.min(H - 6, yy + 7)));
}

// ---- Mini Cockpit PFD Artificial Horizon (Feature 5) ----
