towerAudio.addEventListener('play', () => {
  state.speaking = true;
  if (state.liveChannel) vhhhAudio.volume = volume() * 0.2;
});
towerAudio.addEventListener('ended', () => {
  state.speaking = false;
  restoreLiveRadio();
});
towerAudio.addEventListener('pause', () => {
  state.speaking = false;
  restoreLiveRadio();
});
towerAudio.addEventListener('error', () => {
  state.speaking = false;
  restoreLiveRadio();
});

vhhhAudio.addEventListener('playing', () => {
  state.livePlaying = true;
  const ch = CHANNELS[state.liveChannel];
  if (ch) {
    document.getElementById('comms-lbl').textContent = ch.lbl;
    document.getElementById('atc-txt').textContent = `[ON AIR] ${ch.desc} · Connected`;
  }
});
vhhhAudio.addEventListener('pause', () => {
  state.livePlaying = false;
});
vhhhAudio.addEventListener('error', () => {
  state.livePlaying = false;
  const ch = CHANNELS[state.liveChannel];
  if (ch)
    document.getElementById('atc-txt').textContent =
      `[TUNER] ${ch.desc} · Unavailable. Select again to retry.`;
});

function toggleChannel(id) {
  if (!CUSTOM) {
    if (!$('config').open) prefs();
    return;
  }
  const next = state.liveChannel === id ? null : id;
  state.liveChannel = next;
  tune();
  Object.keys(CHANNELS).forEach((k) => {
    const btn = document.getElementById('btn-ch-' + k);
    if (btn) btn.classList.toggle('on-g', k === next);
  });
  if (next) {
    const ch = CHANNELS[next];
    document.getElementById('comms-lbl').textContent = ch.lbl;
    document.getElementById('atc-txt').textContent = `[TUNER] Connecting to ${ch.desc}...`;
    vhhhAudio.src = `${ch.url}?t=${Date.now()}`;
    vhhhAudio.volume = volume() * (state.speaking ? 0.2 : 1);
    vhhhAudio.play().catch(() => {
      document.getElementById('atc-txt').textContent = `[TUNER] Select again to play ${ch.desc}.`;
    });
  } else {
    vhhhAudio.pause();
    vhhhAudio.removeAttribute('src');
    vhhhAudio.load();
    state.livePlaying = false;
    document.getElementById('comms-lbl').textContent = '● ATC TOWER · 118.45 MHz · TOWER VOICE';
    document.getElementById('atc-txt').textContent = '[TUNER] Radio off';
  }
}

function toggleTTS() {
  if (!CUSTOM && !('speechSynthesis' in window)) {
    showCapToast('BROWSER VOICE UNAVAILABLE');
    return;
  }
  state.ttsOn = !state.ttsOn;
  showCapToast(state.ttsOn ? 'TOWER VOICE ON' : 'TOWER VOICE OFF');
  const b = document.getElementById('btn-tts');
  b.classList.toggle('on-a', state.ttsOn);
  tune();
  if (state.ttsOn)
    speakTower(CUSTOM ? '塔台频道已接入，准备播报头顶航班。' : 'SkyDeck. Tower voice enabled.');
  else {
    towerAudio.pause();
    if (!CUSTOM) window.speechSynthesis.cancel();
  }
}
function speakTower(text) {
  const now = new Date();
  const hhmm = yiwu.format(now).slice(0, 5);
  document.getElementById('atc-txt').textContent = `[${hhmm}] TOWER VOICE · ${state.ttsOn ? 'ON' : 'OFF'}`;
  if (!state.ttsOn || !text) return;
  if (!CUSTOM) {
    const synth = window.speechSynthesis;
    if (!synth || !volume()) return;
    const phrase = new SpeechSynthesisUtterance(text);
    phrase.lang = 'en-US';
    const local = synth.getVoices().find((v) => v.localService && v.lang.startsWith('en'));
    if (!local) {
      showCapToast('INSTALL AN ENGLISH DEVICE VOICE');
      state.ttsOn = false;
      $('btn-tts').classList.remove('on-a');
      tune();
      return;
    }
    phrase.voice = local;
    phrase.volume = volume();
    phrase.onstart = () => (state.speaking = true);
    phrase.onend = phrase.onerror = () => (state.speaking = false);
    synth.speak(phrase);
    return;
  }
  towerAudio.src = `/radar/api/tts?text=${encodeURIComponent(text)}`;
  towerAudio.play().catch(() => {});
}

// ---- RainViewer Proxied Layer ----
function toggleRain() {
  if (RECEIVER) {
    showCapToast('WEATHER FEED REQUIRED');
    return;
  }
  state.rainOn = !state.rainOn;
  document.getElementById('btn-rain').classList.toggle('on-g', state.rainOn);
  if (state.rainOn)
    request('/radar/api/rain')
      .then((r) => r.json())
      .then((d) => {
        if (!d.path) throw Error();
        state.rainMeta = d;
      })
      .catch(() => {
        state.rainOn = false;
        $('btn-rain').classList.remove('on-g');
        showCapToast('WEATHER UNAVAILABLE');
      });
}
function lonLatToTileF(lon, lat, z) {
  const n = Math.pow(2, z),
    r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
}
function tileToLonLat(x, y, z) {
  const n = Math.pow(2, z);
  return [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI];
}
function geoToLocal(lon, lat, scale) {
  return stationXY(lon, lat).map((v) => v * scale);
}
function drawRain(scale) {
  if (!state.rainOn || !state.rainMeta || !state.rainMeta.path) return;
  if (!CUSTOM) {
    for (const [x, y, size] of [
      [-17, -12, 12],
      [22, -28, 16],
      [2, -3, 1.8],
      [-3, 4, 2],
    ]) {
      const r = size * scale,
        g = ctx.createRadialGradient(x * scale, y * scale, 0, x * scale, y * scale, r);
      g.addColorStop(0, '#f4bb3588');
      g.addColorStop(0.38, '#24866396');
      g.addColorStop(1, '#518fc400');
      ctx.fillStyle = g;
      ctx.fillRect(x * scale - r, y * scale - r, 2 * r, 2 * r);
    }
    return;
  }
  const z = state.rangeKm <= 30 ? 8 : state.rangeKm <= 60 ? 7 : 6;
  const [cxF, cyF] = lonLatToTileF(HOME_LON, HOME_LAT, z);
  const cxT = Math.floor(cxF),
    cyT = Math.floor(cyF);
  ctx.save();
  ctx.globalAlpha = 0.6;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const tx = cxT + dx,
        ty = cyT + dy;
      const k = `${state.rainMeta.path}/${z}/${tx}/${ty}`;
      let img = state.rainTiles[k];
      if (!img) {
        img = new Image();
        img.src = `/radar/api/raintile/${z}/${tx}/${ty}.png`;
        state.rainTiles[k] = img;
      }
      if (img.complete && img.naturalWidth > 0) {
        const [lo0, la0] = tileToLonLat(tx, ty, z),
          [lo1, la1] = tileToLonLat(tx + 1, ty + 1, z);
        const [x0, y0] = geoToLocal(lo0, la0, scale),
          [x1, y1] = geoToLocal(lo1, la1, scale);
        ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0);
      }
    }
  }
  ctx.restore();
}

// ---- Real Aircraft Photo Loader (same-origin photo proxy) + 3D Fallback ----
async function loadPhotoFor(a) {
  if (!CUSTOM) {
    applyPhotoDisplay();
    return;
  }
  const key = `${a.reg}|${a.hex}|${a.icao}|${a.typ}`;
  if (state.photoKey === key) return;
  state.photoKey = key;
  state.photoReady = false;
  document.getElementById('p-reg').textContent = `${a.reg || a.cs} · ${a.typ || 'JET'}`;
  state.credit = '';
  applyPhotoDisplay();

  let meta = state.photoCache[key];
  if (!meta) {
    try {
      const r = await request(
        `/radar/api/photo?reg=${encodeURIComponent(a.reg || '')}&hex=${encodeURIComponent(a.hex || '')}&al=${encodeURIComponent(a.icao || '')}&typ=${encodeURIComponent(a.typ || '')}`,
      );
      meta = await r.json();
      meta.url = safePhoto(meta.url);
      state.photoCache[key] = meta;
    } catch (e) {
      meta = { url: '' };
    }
  }
  if (state.photoKey !== key) return;
  if (safePhoto(meta?.url)) {
    const img = document.getElementById('ac-photo');
    img.onload = () => {
      if (state.photoKey !== key) return;
      state.photoReady = true;
      state.credit = meta.credit ? `${meta.credit}` : '';
      applyPhotoDisplay();
      const ck = (a.reg || a.cs || '').toUpperCase();
      if (ck && state.cards[ck] && !state.cards[ck].photo) {
        state.cards[ck].photo = meta.url;
        try {
          localStorage.setItem(cardsKey, JSON.stringify(state.cards));
        } catch (e) {}
      }
    };
    img.onerror = () => {
      state.photoReady = false;
      applyPhotoDisplay();
    };
    img.src = meta.url;
  }
}

// ---- Compact Lit 3D Fallback Model ----
function buildSimple3D(typ) {
  const k = (typ || '').toUpperCase();
  const isWide =
    k.startsWith('A35') ||
    k.startsWith('A33') ||
    k.startsWith('B77') ||
    k.startsWith('B78') ||
    k.startsWith('B74') ||
    k.startsWith('A38');
  const wSpan = isWide ? 1.18 : 1.0,
    fLen = isWide ? 1.15 : 1.02,
    fRad = isWide ? 0.13 : 0.095;
  const faces = [];
  const addQ = (a, b, c, d, kind) => faces.push({ pts: [a, b, c, d], kind });
  const st = [
    [-1.04 * fLen, 0.01, -0.02],
    [-0.85 * fLen, fRad * 0.8, 0],
    [-0.3 * fLen, fRad, 0],
    [0.4 * fLen, fRad * 0.95, 0],
    [0.85 * fLen, fRad * 0.4, 0.04],
    [1.02 * fLen, 0.02, 0.06],
  ];
  const segs = 12;
  const rings = st.map(([z, r, cy]) =>
    Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * Math.PI * 2;
      return [Math.cos(a) * r, cy + Math.sin(a) * r * 1.08, z];
    }),
  );
  for (let s = 0; s < rings.length - 1; s++)
    for (let i = 0; i < segs; i++)
      addQ(rings[s][i], rings[s][(i + 1) % segs], rings[s + 1][(i + 1) % segs], rings[s + 1][i], 'body');
  for (const side of [-1, 1]) {
    addQ(
      [side * fRad * 0.8, -fRad * 0.2, -0.22 * fLen],
      [side * wSpan, 0.09, 0.12 * fLen],
      [side * wSpan, 0.09, 0.32 * fLen],
      [side * fRad * 0.8, -fRad * 0.2, 0.18 * fLen],
      'wing',
    );
    addQ(
      [0, 0.05, 0.72 * fLen],
      [side * 0.38, 0.08, 0.88 * fLen],
      [side * 0.38, 0.08, 0.97 * fLen],
      [0, 0.05, 0.9 * fLen],
      'wing',
    );
  }
  addQ(
    [0, fRad * 0.6, 0.56 * fLen],
    [0, 0.46, 0.84 * fLen],
    [0, 0.46, 1.02 * fLen],
    [0, fRad * 0.3, 0.96 * fLen],
    'tail',
  );
  return faces;
}
const m3Cache = {};
function render3DFallback(typ, t, vs) {
  const fam = (typ || 'B738').slice(0, 3);
  if (!m3Cache[fam]) m3Cache[fam] = buildSimple3D(typ);
  const faces = m3Cache[fam];
  const bg = ctx3.createRadialGradient(W3 / 2, H3 / 2, 10, W3 / 2, H3 / 2, W3 * 0.65);
  bg.addColorStop(0, '#307c7c');
  bg.addColorStop(1, '#003134');
  ctx3.fillStyle = bg;
  ctx3.fillRect(0, 0, W3, H3);
  const yaw = t * 0.55,
    pitch = 0.36 + Math.max(-0.18, Math.min(0.2, (vs || 0) / 8000));
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const fov = Math.min(W3, H3) * 1.45,
    dist = 3.1;
  const xf = ([x, y, z]) => {
    const x1 = x * cy - z * sy,
      z1 = x * sy + z * cy;
    return [x1, y * cp - z1 * sp, y * sp + z1 * cp + dist];
  };
  const pr = ([x, y, z]) => {
    const s = fov / Math.max(0.4, z);
    return [W3 / 2 + x * s, H3 / 2 - y * s, z];
  };
  const list = faces
    .map((f) => {
      const tp = f.pts.map(xf);
      const z = tp.reduce((a, p) => a + p[2], 0) / tp.length;
      return { z, p2: tp.map(pr), kind: f.kind };
    })
    .sort((a, b) => b.z - a.z);
  for (const it of list) {
    ctx3.beginPath();
    it.p2.forEach((p, i) => (i ? ctx3.lineTo(p[0], p[1]) : ctx3.moveTo(p[0], p[1])));
    ctx3.closePath();
    ctx3.fillStyle = it.kind === 'body' ? '#ffedc9' : it.kind === 'wing' ? '#a8dcc9' : '#ec5822';
    ctx3.strokeStyle = it.kind === 'body' ? '#136568' : '#264f51';
    ctx3.lineWidth = 0.8;
    ctx3.fill();
    ctx3.stroke();
  }
}
