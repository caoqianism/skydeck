let frameTime = 0,
  blips = [],
  mapKey = '',
  paperMap;
const rad = Math.PI / 180,
  ink = '#003b3b',
  signal = '#d9360d',
  cream = '#fff4d6';
function drawChart(R) {
  const k = [CW, CH, canvas.width, state.rangeKm, state.adminCounties.length, document.fonts.status].join(
    ':',
  );
  if (k === mapKey && paperMap) return;
  mapKey = k;
  paperMap = document.createElement('canvas');
  paperMap.width = canvas.width;
  paperMap.height = canvas.height;
  const p = paperMap.getContext('2d'),
    z = R / state.rangeKm;
  p.scale(canvas.width / CW, canvas.height / CH);
  p.fillStyle = '#a3dec9';
  p.fillRect(0, 0, CW, CH);
  p.translate(CW / 2, CH * 0.47);
  for (const county of state.adminCounties) {
    const home = county.n.includes('义乌');
    p.lineJoin = 'round';
    p.strokeStyle = '#29625e';
    p.lineWidth = home ? 1.65 : 0.87;
    p.fillStyle = home
      ? '#daebc4'
      : ['#a5dfc7', '#b0e6d0', '#9edac3', '#d2eac7', '#b9e6cb'][Math.abs(Math.round(county.c[0] * 109)) % 5];
    for (const ring of county.p) {
      p.beginPath();
      for (const [lo, la] of ring) {
        const [x, y] = geoToLocal(lo, la, z);
        p.lineTo(x, y);
      }
      p.closePath();
      p.fill();
      p.stroke();
    }
  }
  p.save();
  if (RECEIVER) {
    p.strokeStyle = '#3c706250';
    p.lineWidth = 0.8;
    for (let i = -10; i <= 10; i++) {
      p.beginPath();
      p.moveTo((i * R) / 5, -CH);
      p.lineTo((i * R) / 5, CH);
      p.moveTo(-CW, (i * R) / 5);
      p.lineTo(CW, (i * R) / 5);
      p.stroke();
    }
  }
  p.strokeStyle = '#3474666b';
  p.lineWidth = 0.64;
  if (!RECEIVER)
    for (const [sx, sy, r] of [
      [0.46, -0.4, 0.28],
      [-0.49, 0.32, 0.24],
      [0.57, 0.56, 0.41],
      [-0.48, -0.65, 0.31],
    ]) {
      for (let j = 0; j < 11; j++) {
        p.beginPath();
        for (let i = 0; i < 181; i++) {
          const a = i * 2 * rad,
            d =
              r * (0.31 + 0.067 * j) +
              0.008 * Math.cos(11 * a) +
              0.03 * Math.sin(3 * a) +
              0.004 * Math.sin(29 * a);
          p.lineTo(
            sx * CW + R * d * 1.3 * Math.cos(a),
            sy * CH + R * d * Math.sin(a) - R * d * 0.7 * Math.cos(a),
          );
        }
        p.stroke();
      }
    }
  p.restore();
  p.strokeStyle = ink;
  p.fillStyle = ink;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  const F = R / 320;
  for (let i = 1; i <= 5; i++) {
    const a = (R * i) / 5;
    p.lineWidth = i === 5 ? 2 * F : 0.74 * F;
    p.beginPath();
    p.arc(0, 0, a, 0, 2 * Math.PI);
    p.stroke();
    if (i < 5) {
      p.font = '800 ' + Math.max(9, 16 * F) + 'px Deck, sans-serif';
      if (Math.abs(heading(station.bearing + 180) - 180) > 14 || i <= 1)
        p.fillText(+((state.rangeKm * i) / 5).toFixed(1) + ' KM', 31 * F, -a);
    }
  }
  p.lineWidth = 0.68 * F;
  p.beginPath();
  p.moveTo(-R, 0);
  p.lineTo(R, 0);
  p.moveTo(0, -R);
  p.lineTo(0, R);
  p.stroke();
  for (let deg = 0; deg < 360; deg += 10) {
    p.save();
    p.rotate(deg * rad);
    p.lineWidth = F * (deg % 30 ? 1 : 2.8);
    p.beginPath();
    p.moveTo(0, -R + (deg % 30 ? 15 : 19) * F);
    p.lineTo(0, -R - (deg % 30 ? 0 : 7) * F);
    p.stroke();
    p.restore();
    if (deg % 30) continue;
    const ax = Math.sin(deg * rad),
      ay = -Math.cos(deg * rad);
    p.font = '800 ' + Math.max(10, 22 * F) + 'px Deck,sans-serif';
    p.fillText(String(deg).padStart(3, '0') + '°', ax * (R + 33 * F), ay * (R + 17 * F));
    if (deg % 90 === 0) {
      p.font = '850 ' + Math.max(10, 24 * F) + 'px Jet,sans-serif';
      p.fillText(pointNames[deg / 45], ax * (R + 72 * F), ay * (R + 39 * F));
    }
  }
}
const plane = new Path2D(
  'M0 -17 Q3 -16 3 -8 L3 -4 L16 3 L16 6 L2 2 L1.5 10 L7 14 L7 16 L0 14 L-7 16 L-7 14 L-1.5 10 L-2 2 L-16 6 L-16 3 L-3 -4 L-3 -8 Q-3 -16 0 -17Z',
);
function chart(t, live, active) {
  const cx = CW / 2,
    cy = CH * 0.47,
    R = Math.min(CW * 0.388, CH * 0.397),
    z = R / state.rangeKm,
    F = R / 320;
  drawChart(R);
  ctx.drawImage(paperMap, 0, 0, CW, CH);
  ctx.save();
  ctx.translate(cx, cy);
  drawRain(z);
  if (state.histOn) {
    ctx.strokeStyle = '#037c7566';
    ctx.lineWidth = 1;
    for (const pts of state.histTrails) {
      ctx.beginPath();
      for (const [lo, la] of pts) ctx.lineTo(...geoToLocal(lo, la, z));
      ctx.stroke();
    }
  }
  const w = R * Math.min(1, getWinMaxKm() / state.rangeKm),
    a = (WIN_AZ_MIN - 90) * rad,
    end = (WIN_AZ_MAX - 90) * rad,
    mid = (a + end) / 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, R, a, end);
  ctx.closePath();
  ctx.fillStyle = '#ff885226';
  ctx.fill();
  ctx.strokeStyle = '#c9522b9e';
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.55 * F;
  ctx.fillStyle = '#ff80505e';
  ctx.strokeStyle = signal;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, w, a, end);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const h = w > 0.64 * R ? w * 0.64 : Math.max(w + 36 * F, R * 0.58);
  ctx.font = '850 ' + Math.max(10, 21 * F) + 'px Jet,sans-serif';
  ctx.fillStyle = '#b42c0c';
  ctx.fillText('WINDOW', Math.cos(mid) * h, Math.sin(mid) * h);
  ctx.fillText(getWinMaxKm() + ' KM', Math.cos(mid) * h, Math.sin(mid) * h + 23 * F);
  for (const [angle, sign] of [
    [a, -1],
    [end, 1],
  ]) {
    const deg = heading(Math.round(angle / rad + 90)) || 360;
    const x = 0.91 * Math.cos(angle + sign * 0.085),
      y = 0.91 * Math.sin(angle + sign * 0.085);
    ctx.fillStyle = signal;
    ctx.fillRect(x * R - 23 * F, y * R - 11 * F, 46 * F, 22 * F);
    ctx.fillStyle = cream;
    ctx.font = '850 ' + 17 * F + 'px Jet,sans-serif';
    ctx.fillText(deg + '°', x * R, y * R + 2 * F);
  }
  ctx.beginPath();
  ctx.arc(0, 0, 9 * F, 0, Math.PI * 2);
  ctx.fillStyle = signal;
  ctx.fill();
  ctx.strokeStyle = cream;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = '860 ' + 24 * F + 'px Jet, sans-serif';
  ctx.fillText(station.code, 0, 26 * F);
  blips = [];
  const edges = new Set(),
    sort = live.filter((b) => b !== active);
  if (active) sort.push(active);
  for (const b of sort) {
    let x = b.dx * z,
      y = b.dy * z,
      on = b === active;
    const width = cx - 28 * F,
      height = cy - 29 * F,
      bound = Math.max(Math.abs(x) / width, Math.abs(y) / height, 0.00001),
      edge = b.dist > state.rangeKm ? 2 : 0;
    if (edge > 1) {
      x /= bound;
      y /= bound;
      const k = Math.round(x / 38) + '_' + Math.round(y / 38);
      if (!on && edges.has(k)) continue;
      edges.add(k);
    }
    const c = on ? signal : ink;
    blips.push({ a: b, x: x + cx, y: y + cy, edge: edge > 1 });
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(F, F);
    if (edge > 1 && !on) {
      ctx.rotate(Math.atan2(y, x));
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.globalAlpha = b.closing ? 0.99 : 0.67;
      for (let k of [-5, 4]) {
        ctx.beginPath();
        ctx.moveTo(k - 3, -6);
        ctx.lineTo(k + 2, 0);
        ctx.lineTo(k - 3, 6);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    ctx.save();
    ctx.rotate(b.hdg * rad);
    if (b.spd > 50) {
      const grad = ctx.createLinearGradient(0, 13, 0, 90);
      grad.addColorStop(0, '#fffada');
      grad.addColorStop(1, '#fffada00');
      ctx.fillStyle = grad;
      ctx.fillRect(-2, 13, 4, 77);
    }
    ctx.fillStyle = c;
    ctx.scale(on ? 1.16 : 0.93, on ? 1.16 : 0.93);
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = cream;
    ctx.stroke(plane);
    ctx.fill(plane);
    ctx.restore();
    if (on) {
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(12, -25);
        ctx.lineTo(25, -25);
        ctx.lineTo(25, -12);
        ctx.stroke();
      }
      ctx.font = '850 19px Jet,sans-serif';
      let name = (b.cs || b.typ || 'JET') + (edge ? ' ›' : '');
      let l = ctx.measureText(name).width + 15,
        dx =
          x + F * (l + 36) > width ||
          (x < 0 && x + F * (l + 32) > -F * 29 && Math.abs(y) < 45 * F && x - l * F - 32 * F > -width)
            ? -l - 32
            : 32;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.roundRect(dx, -14, l, 28, 5);
      ctx.fill();
      ctx.fillStyle = cream;
      ctx.fillText(name, dx + l / 2, 2);
    }
    ctx.restore();
  }
  if (state.ridOn)
    for (const d of state.drones.filter((d) => d.hasLoc)) {
      const x = d.dx * z,
        y = d.dy * z;
      ctx.save();
      ctx.translate(x, y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ae3513';
      ctx.fillStyle = '#ae3513';
      ctx.beginPath();
      ctx.arc(0, 0, 10 + 6 * Math.sin(t * 3), 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillRect(-3, -3, 6, 6);
      ctx.font = 'bold 13px Jet';
      ctx.fillText('RID ' + Math.round(d.dist * 1000) + ' m', 0, -23);
      ctx.restore();
    }
  ctx.restore();
}

function resizeAll() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const r1 = canvas.getBoundingClientRect();
  CW = Math.max(300, Math.round(r1.width));
  CH = Math.max(260, Math.round(r1.height));
  canvas.width = Math.round(CW * dpr);
  canvas.height = Math.round(CH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const r3 = $('picture').getBoundingClientRect();
  W3 = Math.max(240, Math.round(r3.width || 400));
  H3 = Math.max(1, Math.round(r3.height || 215));
  c3d.width = Math.round(W3 * dpr);
  c3d.height = Math.round(H3 * dpr);
  ctx3.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeAll);
resizeAll();

request('/radar/admin_zj.json')
  .then((r) => r.json())
  .then((d) => {
    state.adminCounties = d.counties || [];
  })
  .catch(() => {});
request('/radar/world_land.json')
  .then((r) => r.json())
  .then((d) => {
    state.worldRings = d.rings || [];
  })
  .catch(() => {});

document.querySelectorAll('#rng-grp button').forEach((btn) => {
  btn.onclick = () => {
    state.rangeKm = Number(btn.dataset.r);
    document
      .querySelectorAll('#rng-grp button')
      .forEach((b) => b.classList.toggle('on-g', Number(b.dataset.r) === state.rangeKm));
    updateUI();
  };
});
