// ---- S4 Idle Screensaver (3 min idle) ----
const IDLE_SS_MS = 180000;
function resetIdleTimer() {
  state.lastActTs = performance.now();
  if (state.idleOn) exitIdleSS();
}
['pointerdown', 'keydown', 'wheel'].forEach((ev) =>
  window.addEventListener(ev, resetIdleTimer, { passive: true }),
);

function enterIdleSS(e) {
  if (e) e.stopPropagation();
  state.idleOn = true;
  document.getElementById('idle-ss').classList.add('show');
}
function exitIdleSS() {
  state.idleOn = false;
  state.lastActTs = performance.now();
  document.getElementById('idle-ss').classList.remove('show');
}
function drawIdleScreensaver(t, live, active, isOverhead) {
  const bc = document.getElementById('idle-c');
  if (!bc) return;
  const rect = bc.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(400, Math.round(rect.width)),
    H = Math.max(260, Math.round(rect.height));
  if (bc.width !== Math.round(W * dpr) || bc.height !== Math.round(H * dpr)) {
    bc.width = Math.round(W * dpr);
    bc.height = Math.round(H * dpr);
  }
  const c = bc.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  const d = new Date(),
    hour = Number(yiwu.format(d).slice(0, 2));
  const isDeepNight = hour >= 22 || hour < 7;
  const dim = isDeepNight ? 0.62 : 1.0;
  const al = (v) => (v * dim).toFixed(3);
  const cx = W * 0.5,
    cy = H * 0.51;
  const R = Math.min(W, H) * 0.44;
  const sc = R / state.rangeKm;

  // 100% Full-Screen Edge-to-Edge Matte Dark Charcoal Radar
  c.fillStyle = '#022627';
  c.fillRect(0, 0, W, H);

  // Precision Idle micro-grid across entire screen
  c.strokeStyle = `rgba(255,255,255,${al(0.032)})`;
  c.lineWidth = 1;
  for (let gx = cx % 36; gx < W; gx += 36) {
    c.beginPath();
    c.moveTo(gx, 0);
    c.lineTo(gx, H);
    c.stroke();
  }
  for (let gy = cy % 36; gy < H; gy += 36) {
    c.beginPath();
    c.moveTo(0, gy);
    c.lineTo(W, gy);
    c.stroke();
  }

  // Map outlines where supplied by the selected source.
  {
    c.save();
    c.translate(cx, cy);
    for (const co of state.adminCounties) {
      const isH = Math.hypot(co.c[0] - HOME_LON, co.c[1] - HOME_LAT) < 0.14;
      c.strokeStyle = isH ? `rgba(255,255,255,${al(0.18)})` : `rgba(255,255,255,${al(0.065)})`;
      c.lineWidth = isH ? 1.2 : 0.8;
      for (const ring of co.p) {
        c.beginPath();
        ring.forEach(([lo, la], i) => {
          const [px, py] = geoToLocal(lo, la, sc);
          i ? c.lineTo(px, py) : c.moveTo(px, py);
        });
        c.closePath();
        c.stroke();
      }
    }
    // Calibrated Window Sight Cone in faint Safety-Orange
    const coneR = Math.min(R * 1.15, getWinMaxKm() * sc);
    const wa0 = ((WIN_AZ_MIN - 90) * Math.PI) / 180,
      wa1 = ((WIN_AZ_MAX - 90) * Math.PI) / 180;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, coneR, wa0, wa1);
    c.closePath();
    c.fillStyle = `rgba(239,88,34,${al(0.065)})`;
    c.fill();
    c.setLineDash([3, 4]);
    c.strokeStyle = `rgba(239,88,34,${al(0.32)})`;
    c.lineWidth = 1;
    c.stroke();
    c.setLineDash([]);

    if (station.code === 'YIW') {
      const [yx, yy] = geoToLocal(YIW_LON, YIW_LAT, sc);
      const ux = 0.3173,
        uy = -0.9483,
        hr = Math.max(5.5, 1.5 * sc);
      c.strokeStyle = `rgba(255,242,214,${al(0.7)})`;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(yx - ux * hr, yy - uy * hr);
      c.lineTo(yx + ux * hr, yy + uy * hr);
      c.stroke();
      c.fillStyle = `rgba(161,161,170,${al(0.65)})`;
      c.font = 'bold 10px Jet, Arial, monospace';
      c.fillText('YIW', yx - 26, yy + 4);
    }
    c.restore();
  }

  // Giant Concentric Range Rings + 10-degree Outer Ticks + Full Crosshair
  c.strokeStyle = `rgba(255,255,255,${al(0.085)})`;
  c.lineWidth = 1;
  for (const f of [0.33, 0.66, 1.0, 1.38]) {
    c.beginPath();
    c.arc(cx, cy, R * f, 0, Math.PI * 2);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(0, cy);
  c.lineTo(W, cy);
  c.moveTo(cx, 0);
  c.lineTo(cx, H);
  c.stroke();
  c.strokeStyle = `rgba(255,255,255,${al(0.16)})`;
  for (let deg = 0; deg < 360; deg += 10) {
    const rd = ((deg - 90) * Math.PI) / 180,
      inn = deg % 30 === 0 ? R - 8 : R - 4;
    c.beginPath();
    c.moveTo(cx + Math.cos(rd) * inn, cy + Math.sin(rd) * inn);
    c.lineTo(cx + Math.cos(rd) * R, cy + Math.sin(rd) * R);
    c.stroke();
  }

  // Full-Screen Dimmed Safety-Orange Radar Sweep
  const ang = ((t / 6.0) * Math.PI * 2) % (Math.PI * 2);
  const cg = c.createConicGradient(ang - Math.PI / 2, cx, cy);
  cg.addColorStop(0, 'rgba(239,88,34,0)');
  cg.addColorStop(0.84, 'rgba(239,88,34,0)');
  cg.addColorStop(1, `rgba(239,88,34,${al(0.18)})`);
  c.fillStyle = cg;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = `rgba(239,88,34,${al(0.75)})`;
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(cx, cy);
  c.lineTo(cx + Math.sin(ang) * W, cy - Math.cos(ang) * W);
  c.stroke();
  c.strokeStyle = `rgba(255,112,40,${al(0.85)})`;
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(cx, cy, R + 2, ang - Math.PI / 2 - 0.16, ang - Math.PI / 2 + 0.02);
  c.stroke();

  // Aircraft Silhouettes + Tapered Silky Trails + Sweep Echo Rings
  const drawIdlePlane = (x, y, hdg, col, sz) => {
    c.save();
    c.translate(x, y);
    c.rotate((hdg * Math.PI) / 180);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, -sz);
    c.lineTo(sz * 0.22, -sz * 0.24);
    c.lineTo(sz * 0.92, sz * 0.12);
    c.lineTo(sz * 0.92, sz * 0.32);
    c.lineTo(sz * 0.22, sz * 0.16);
    c.lineTo(sz * 0.18, sz * 0.65);
    c.lineTo(sz * 0.48, sz * 0.85);
    c.lineTo(sz * 0.48, sz * 0.98);
    c.lineTo(0, sz * 0.84);
    c.lineTo(-sz * 0.48, sz * 0.98);
    c.lineTo(-sz * 0.48, sz * 0.85);
    c.lineTo(-sz * 0.18, sz * 0.65);
    c.lineTo(-sz * 0.22, sz * 0.16);
    c.lineTo(-sz * 0.92, sz * 0.32);
    c.lineTo(-sz * 0.92, sz * 0.12);
    c.lineTo(-sz * 0.22, -sz * 0.24);
    c.closePath();
    c.fill();
    c.restore();
  };
  for (const a of live) {
    const px = cx + a.dx * sc,
      py = cy + a.dy * sc;
    if (px < 16 || px > W - 16 || py < 16 || py > H - 16) continue;
    const isSel = active && a.id === active.id;
    // Soft sweep echo ring
    const eAge = state.echoTimes[a.id] != null ? t - state.echoTimes[a.id] : 99;
    if (eAge >= 0 && eAge < 1.5) {
      const ef = eAge / 1.5;
      c.strokeStyle = isSel
        ? `rgba(239,88,34,${al((1 - ef) * 0.72)})`
        : `rgba(212,216,222,${al((1 - ef) * 0.42)})`;
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(px, py, 5 + ef * 20, 0, Math.PI * 2);
      c.stroke();
    }
    // Tapered silky tail trail
    const tr = state.trails[a.id];
    if (tr && tr.length) {
      const pts = tr.map(([lo, la]) => {
        const [lx, ly] = geoToLocal(lo, la, sc);
        return [cx + lx, cy + ly];
      });
      pts.push([px, py]);
      c.lineCap = 'round';
      const rgb = isSel ? '239,88,34' : '212,216,222';
      for (let i = 0; i < pts.length - 1; i++) {
        const frac = (i + 1) / (pts.length - 1);
        c.lineWidth = (isSel ? 2.3 : 1.4) * (0.35 + 0.65 * frac);
        c.strokeStyle = `rgba(${rgb},${al((isSel ? 0.85 : 0.45) * Math.pow(frac, 1.5))})`;
        c.beginPath();
        c.moveTo(pts[i][0], pts[i][1]);
        c.lineTo(pts[i + 1][0], pts[i + 1][1]);
        c.stroke();
      }
    }
    drawIdlePlane(
      px,
      py,
      a.hdg,
      isSel ? `rgba(239,88,34,${al(0.96)})` : `rgba(220,224,230,${al(0.84)})`,
      isSel ? 10 : 7,
    );
    if (isSel) {
      c.strokeStyle = `rgba(239,88,34,${al(0.65)})`;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(px, py, 15 + Math.sin(t * 2.5) * 1.8, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = `rgba(255,112,48,${al(0.95)})`;
      c.font = 'bold 12px Jet, Arial, monospace';
      c.fillText(a.cs, px + 18, py + 4);
    }
  }
  c.fillStyle = `rgba(239,88,34,${al(0.95)})`;
  c.beginPath();
  c.arc(cx, cy, 3.6, 0, Math.PI * 2);
  c.fill();

  // ---- Floating Minimalist 4-Corner HUD (Zero Blocking Cards) ----
  const wxTxt = document.getElementById('wx-bar').textContent || '';
  const batStr = state.batPct != null ? `  ·  BAT ${state.batChg ? '⚡' : ''}${state.batPct}%` : '';
  // Top-Left
  c.fillStyle = `rgba(239,88,34,${al(0.92)})`;
  c.fillRect(24, 24, 11, 11);
  c.fillStyle = `rgba(255,242,214,${al(0.88)})`;
  c.font = 'bold 14px Jet, Arial, monospace';
  c.fillText(station.code + ' AIRSPACE', 44, 34);
  c.fillStyle = `rgba(166,213,197,${al(0.85)})`;
  c.font = '12px Jet, Arial, "PingFang SC", sans-serif';
  c.fillText(wxTxt + (W >= 640 ? batStr : ''), 24, 56);

  // Top-Right: Giant Floating Swiss Clock
  c.textAlign = 'right';
  c.fillStyle = `rgba(255,242,214,${al(0.9)})`;
  c.font = W > 580 ? '800 62px Jet' : '800 38px Jet';
  c.fillText(yiwu.format(d).slice(0, 5), W - 65, 68);
  c.fillStyle = `rgba(239,88,34,${al(0.92)})`;
  c.font = 'bold 24px Jet, Arial, monospace';
  c.fillText(yiwu.format(d).slice(5), W - 24, 68);
  c.fillStyle = `rgba(166,213,197,${al(0.82)})`;
  c.font = '12px Jet, Arial, sans-serif';
  c.fillText(dayStamp.format(d).toUpperCase() + '   /   ' + $('feed').textContent, W - 24, 90);
  c.textAlign = 'left';

  // Bottom-Left: Minimal Focal Target HUD + 2px Orange Progress Thread
  if (active) {
    const dirCn = pointNames[Math.round(active.brg / 45) & 7];
    if (active.route_km > 0) {
      c.fillStyle = `rgba(255,255,255,${al(0.12)})`;
      c.fillRect(24, H - 64, 240, 2.5);
      c.fillStyle = `rgba(239,88,34,${al(0.9)})`;
      c.fillRect(24, H - 64, 240 * (active.pct / 100), 2.5);
    }
    c.fillStyle = `rgba(239,88,34,${al(0.95)})`;
    c.beginPath();
    c.arc(29, H - 46, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(255,242,214,${al(0.92)})`;
    c.font = 'bold 19px Jet, Arial, sans-serif';
    c.fillText(`${active.cs}  ${active.rt || active.al || ''}`, 42, H - 40);
    c.fillStyle = `rgba(181,220,204,${al(0.86)})`;
    c.font = '12px Jet, Arial, sans-serif';
    c.fillText(
      `${active.typ} · ${active.alt}M · ${active.spd ?? '—'}K · ${active.dist.toFixed(1)} KM · ${dirCn} ${active.elev}°`,
      24,
      H - 20,
    );
  }

  // Bottom-Right: Radio + RID + Wake Hint
  const chObj = state.liveChannel ? CHANNELS[state.liveChannel] : null;
  c.textAlign = 'right';
  c.fillStyle = `rgba(168,170,178,${al(0.86)})`;
  c.font = '12px Jet, Arial, "PingFang SC", sans-serif';
  if (W > 800)
    c.fillText(
      `${chObj ? '● ' + chObj.desc : 'RADIO STANDBY'}  ·  ${state.yokeRidOnline ? 'RID BLE5+YOKE' : 'RID STANDBY'}`,
      W - 24,
      H - 40,
    );
  c.fillStyle = `rgba(172,206,190,${al(0.85)})`;
  if (W > 800)
    c.fillText(
      `RANGE ${state.rangeKm}K  ·  ${isDeepNight ? 'DEEP NIGHT' : 'DIM'}  ·  TAP TO WAKE`,
      W - 24,
      H - 20,
    );
  if (W <= 800) c.fillText('TAP TO WAKE', W - 24, H - 70);
  c.textAlign = 'left';

  // Hairline outer frame
  c.strokeStyle = `rgba(255,255,255,${al(0.08)})`;
  c.lineWidth = 1;
  c.strokeRect(10, 10, W - 20, H - 20);
}
